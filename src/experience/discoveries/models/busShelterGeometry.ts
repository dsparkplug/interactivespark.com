import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BufferGeometry, CircleGeometry, CylinderGeometry, Float32BufferAttribute, Vector3 } from "three/webgpu";
import {
	backrestTop,
	benchDepth,
	benchGap,
	benchHalfAngle,
	benchHeight,
	floorHeight,
	innerRadius,
	openingHalfAngle,
	openingHeight,
	roofTop,
	roofUnderside,
	shelterHeight,
	shelterRadius,
	windowAngle,
	windowHigh,
	windowLow,
	windowRadius,
} from "../shelterLayout";

const segmentAngle = Math.PI / 36;
// The wall reaches further into the ground than the real one, so ground that falls the most a site allows leaves no gap.
const buriedDepth = 0.3;
const seatThickness = 0.035;
const backrestFoot = benchHeight + 0.06;
const backrestThickness = 0.03;
const benchBack = innerRadius - benchGap;
const benchFront = benchBack - benchDepth;
const legRadius = 0.02;
const legSpread = 0.8;
// The fibreglass panel sits in a recess in the outside of the wall.
const panelRadius = shelterRadius - 0.02;
const outlinePoints = 16;

interface Row {
	points: Vector3[];
	normals: Vector3[];
}

// Collects strips of quads between pairs of rows of points. Each quad is wound to face along its vertex normals, so
// a surface's winding follows from the way its normals point.
class StripBuilder {
	private readonly _positions: number[] = [];
	private readonly _normals: number[] = [];
	private readonly _indices: number[] = [];

	strip(a: Row, b: Row): this {
		const start = this._positions.length / 3;
		const count = a.points.length;
		for (const row of [a, b]) {
			row.points.forEach((point) => this._positions.push(point.x, point.y, point.z));
			row.normals.forEach((normal) => this._normals.push(normal.x, normal.y, normal.z));
		}
		for (let i = 0; i < count - 1; i++) {
			const [a0, a1, b0, b1] = [start + i, start + i + 1, start + count + i, start + count + i + 1];
			if (facesNormal(a, b, i))
				this._indices.push(a0, a1, b0, a1, b1, b0);
			else
				this._indices.push(a0, b0, a1, a1, b0, b1);
		}
		return this;
	}

	build(): BufferGeometry {
		const geometry = new BufferGeometry();
		geometry.setAttribute("position", new Float32BufferAttribute(this._positions, 3));
		geometry.setAttribute("normal", new Float32BufferAttribute(this._normals, 3));
		geometry.setIndex(this._indices);
		geometry.computeBoundingSphere();
		return geometry;
	}
}

const diagonal = new Vector3();
const otherDiagonal = new Vector3();

// Whether the quad between two rows at an index, taken round its first row and back along its second, winds
// anticlockwise seen from the side its first normal points to. The diagonals' cross product stays sound where one edge
// has shrunk to a point, as at the middle of a disc.
function facesNormal(a: Row, b: Row, index: number): boolean {
	const [a0, a1, b0, b1, normal] = [a.points[index], a.points[index + 1], b.points[index], b.points[index + 1], a.normals[index]];
	if (!a0 || !a1 || !b0 || !b1 || !normal)
		return true;

	diagonal.subVectors(b1, a0);
	otherDiagonal.subVectors(b0, a1);
	return diagonal.cross(otherDiagonal).dot(normal) > 0;
}

function steps(from: number, to: number): number[] {
	const count = Math.max(1, Math.ceil(Math.abs(to - from) / segmentAngle));
	return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

function onCircle(radius: number, angle: number, y: number): Vector3 {
	return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
}

function radial(angle: number, sign: number): Vector3 {
	return new Vector3(Math.cos(angle) * sign, 0, Math.sin(angle) * sign);
}

function row(points: Vector3[], normal: (index: number) => Vector3): Row {
	return { points, normals: points.map((_, index) => normal(index)) };
}

// Part of a cylinder's wall between two angles and two heights, facing out or, with inward, in.
function wall(builder: StripBuilder, radius: number, from: number, to: number, low: number, high: number, inward = false): void {
	const angles = steps(from, to);
	const sign = inward ? -1 : 1;
	builder.strip(
		row(angles.map((angle) => onCircle(radius, angle, low)), (i) => radial(angles[i] ?? 0, sign)),
		row(angles.map((angle) => onCircle(radius, angle, high)), (i) => radial(angles[i] ?? 0, sign)),
	);
}

// A level ring between two radii and two angles, facing up or, with downward, down.
function ring(builder: StripBuilder, inner: number, outer: number, from: number, to: number, y: number, downward = false): void {
	const angles = steps(from, to);
	const up = new Vector3(0, downward ? -1 : 1, 0);
	builder.strip(
		row(angles.map((angle) => onCircle(inner, angle, y)), () => up),
		row(angles.map((angle) => onCircle(outer, angle, y)), () => up),
	);
}

// The end of a wall at an angle, facing round the circle towards larger angles or, with backward, smaller ones.
function wallEnd(builder: StripBuilder, angle: number, inner: number, outer: number, low: number, high: number, backward = false): void {
	const sign = backward ? -1 : 1;
	const normal = new Vector3(-Math.sin(angle) * sign, 0, Math.cos(angle) * sign);
	builder.strip(
		row([onCircle(inner, angle, low), onCircle(outer, angle, low)], () => normal),
		row([onCircle(inner, angle, high), onCircle(outer, angle, high)], () => normal),
	);
}

// The side of a window's slot, through the thickness of the wall, facing into the slot.
function windowSide(builder: StripBuilder, centre: number): void {
	const outline: { along: number; y: number; nx: number; ny: number }[] = [];
	for (const [centreY, from] of [[windowHigh, 0], [windowLow, Math.PI]] as const) {
		for (let i = 0; i <= outlinePoints; i++) {
			const turn = from + (i / outlinePoints) * Math.PI;
			const [nx, ny] = [Math.cos(turn), Math.sin(turn)];
			outline.push({ along: nx * windowRadius, y: centreY + ny * windowRadius, nx, ny });
		}
	}
	outline.push(outline[0] ?? { along: 0, y: 0, nx: 0, ny: 0 });
	const at = (radius: number): Row => {
		const points = outline.map(({ along, y }) => onCircle(radius, centre + along / shelterRadius, y));
		return row(points, (i) => {
			const { along, nx, ny } = outline[i] ?? { along: 0, nx: 0, ny: 0 };
			const angle = centre + along / shelterRadius;
			return new Vector3(Math.sin(angle) * nx, -ny, -Math.cos(angle) * nx);
		});
	};
	builder.strip(at(shelterRadius), at(innerRadius));
}

// The outside of the shelter, which the passenger's shadow never reaches: the outer wall, its ends and top, the sides
// of its windows and the top of the roof.
export function createShellOutside(): BufferGeometry {
	const builder = new StripBuilder();
	const back = Math.PI * 2 - openingHalfAngle;
	wall(builder, shelterRadius, openingHalfAngle, back, -buriedDepth, openingHeight);
	wall(builder, shelterRadius, 0, Math.PI * 2, openingHeight, shelterHeight);
	wallEnd(builder, openingHalfAngle, innerRadius, shelterRadius, floorHeight, openingHeight, true);
	wallEnd(builder, back, innerRadius, shelterRadius, floorHeight, openingHeight);
	ring(builder, innerRadius, shelterRadius, -openingHalfAngle, openingHalfAngle, openingHeight, true);
	ring(builder, innerRadius, shelterRadius, 0, Math.PI * 2, shelterHeight);
	wall(builder, innerRadius, 0, Math.PI * 2, roofTop, shelterHeight, true);
	ring(builder, 0, innerRadius, 0, Math.PI * 2, roofTop);
	windowSide(builder, windowAngle);
	windowSide(builder, -windowAngle);
	return builder.build();
}

// The inside, where the passenger's shadow falls: the inner wall, the floor and the underside of the roof.
export function createShellInside(): BufferGeometry {
	const builder = new StripBuilder();
	wall(builder, innerRadius, openingHalfAngle, Math.PI * 2 - openingHalfAngle, floorHeight, openingHeight, true);
	wall(builder, innerRadius, 0, Math.PI * 2, openingHeight, roofUnderside, true);
	ring(builder, 0, innerRadius, 0, Math.PI * 2, floorHeight);
	ring(builder, 0, innerRadius, 0, Math.PI * 2, roofUnderside, true);
	return builder.build();
}

// The curved fibreglass seat and backrest.
export function createBench(): BufferGeometry {
	const builder = new StripBuilder();
	const from = Math.PI - benchHalfAngle;
	const to = Math.PI + benchHalfAngle;
	ring(builder, benchFront, benchBack, from, to, benchHeight);
	ring(builder, benchFront, benchBack, from, to, benchHeight - seatThickness, true);
	wall(builder, benchFront, from, to, benchHeight - seatThickness, benchHeight, true);
	wall(builder, benchBack - backrestThickness, from, to, backrestFoot, backrestTop, true);
	ring(builder, benchBack - backrestThickness, benchBack, from, to, backrestTop);
	return builder.build();
}

// The galvanised legs under the front of the seat.
export function createBenchLegs(): BufferGeometry {
	const height = benchHeight - seatThickness - floorHeight;
	const legs = [-legSpread, 0, legSpread].map((share) => {
		const leg = new CylinderGeometry(legRadius, legRadius, height, 6, 1, true);
		const angle = Math.PI + share * benchHalfAngle;
		const radius = benchFront + legRadius * 2;
		leg.translate(Math.cos(angle) * radius, floorHeight + height / 2, Math.sin(angle) * radius);
		return leg;
	});
	const merged = mergeGeometries(legs);
	legs.forEach((leg) => leg.dispose());
	return merged;
}

// The orange panel in the lower circle of each window, curved to the wall, its outside towards its front face.
export function createWindowPanels(): BufferGeometry {
	const panels = [windowAngle, -windowAngle].map((centre) => {
		const panel = new CircleGeometry(windowRadius, 24);
		const position = panel.getAttribute("position");
		const normal = panel.getAttribute("normal");
		for (let i = 0; i < position.count; i++) {
			const angle = centre - position.getX(i) / panelRadius;
			position.setXYZ(i, Math.cos(angle) * panelRadius, windowLow + position.getY(i), Math.sin(angle) * panelRadius);
			normal.setXYZ(i, Math.cos(angle), 0, Math.sin(angle));
		}
		return panel;
	});
	const merged = mergeGeometries(panels);
	panels.forEach((panel) => panel.dispose());
	return merged;
}
