import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
	BoxGeometry,
	BufferGeometry,
	CapsuleGeometry,
	CylinderGeometry,
	Float32BufferAttribute,
	Quaternion,
	Vector3,
} from "three/webgpu";
import { createNoise2D, fbm2D, type Noise2D } from "../../procedural/noise";
import { type SeededRandom, subSeed } from "../../procedural/seededRandom";
import { clamp, lerp } from "../../shared/math";
import { smoothstep } from "../../shared/smoothstep";
import { setVec3, type Vec3, vec3 } from "../../shared/vec3";
import { tentLength } from "../tentLayout";

export const tentHalfWidth = 0.85;
export const ridgeHeight = 1.28;
const halfLength = tentLength / 2;
const eaveHeight = 0.34;
const eaveHalfWidth = 0.8;
// The hem runs a little below the ground, so uneven ground leaves no gap under the walls.
const hemDepth = 0.08;
const ridgeSag = 0.1;
const roofSag = 0.075;
const eaveDrop = 0.07;
const eaveDraw = 0.06;
const hemDraw = 0.05;
const wallBulge = 0.03;
// How far the roof runs on past the end panels, and past the walls as a multiple of its slope.
const endOverhang = 0.07;
const eaveOverhang = 1.07;
const creaseScale = 2.4;
const creaseDepth = 0.03;
const pullDepth = 0.018;
const pullReach = 0.3;
const pullFolds = 7;
const rearBow = 0.06;
// An end panel's rows run from the ridge down to the hem, with the eave this fraction of the way.
const eaveRow = 0.75;
const tieRow = 0.6;
const doorTop = 0.1;
const doorSpread = 0.85;
// How far towards the outside each door flap is tied back, so the two do not match.
const doorFlaps = [{ side: 1, open: 0.8 }, { side: -1, open: 0.66 }] as const;
const flapFolds = 2.5;
const flapFoldDepth = 0.05;
const flapTurnOut = 0.1;

const poleRadius = 0.022;
const poleTop = ridgeHeight + 0.09;
const poleFoot = -0.1;
const ropeRadius = 0.009;
const pegRadius = 0.016;
const pegTop = 0.08;
const pegFoot = -0.1;
const pegLean = 0.03;

interface GuyRope {
	from: Vector3;
	peg: Vector3;
}

const sides = [-1, 1] as const;
// Each eave is guyed at both ends and the middle, and the canvas hangs slack between.
const eaveGuys = [-halfLength, 0, halfLength] as const;
const poleGuyHeight = ridgeHeight + 0.04;
// The front pole has a pair of ropes, spread so that the door stays clear, and the back pole has one.
const guyRopes: readonly GuyRope[] = [
	...eaveGuys.flatMap((x) => sides.map((side) => ({
		from: new Vector3(x, eaveHeight, side * eaveHalfWidth),
		peg: new Vector3(x, 0, side * 1.14),
	}))),
	{ from: new Vector3(halfLength, poleGuyHeight, 0), peg: new Vector3(1.46, 0, 0.5) },
	{ from: new Vector3(halfLength, poleGuyHeight, 0), peg: new Vector3(1.46, 0, -0.5) },
	{ from: new Vector3(-halfLength, poleGuyHeight, 0), peg: new Vector3(-1.54, 0, 0) },
];

// From 0 at the guyed points along the eave to 1 halfway between them.
function slackAlong(x: number): number {
	const gaps = eaveGuys.length - 1;
	return Math.pow(Math.sin(((clamp(x / halfLength, -1, 1) + 1) / 2) * gaps * Math.PI), 2);
}

// From 0 at the poles to 1 halfway between them.
function slackBetweenPoles(x: number): number {
	return Math.max(0, 1 - Math.pow(x / halfLength, 2));
}

// Folds that fan out up the roof from each eave guy, where the rope pulls on the canvas. The odd number of folds
// leaves the eave itself straight.
function pullFold(x: number, up: number): number {
	let fold = 0;
	for (const guy of eaveGuys) {
		const along = x - guy;
		const distance = Math.hypot(along, up) / pullReach;
		const strength = Math.pow(distance * Math.exp(1 - distance), 2);
		fold += Math.cos(Math.atan2(along, up) * pullFolds) * strength * pullDepth;
	}
	return fold;
}

class CanvasShape {
	private readonly _creases: Noise2D;

	constructor(seed: number) {
		this._creases = createNoise2D(seed);
	}

	// A point on one slope of the roof, where `down` runs from 0 at the ridge to 1 at the eave. The slope hangs below
	// a straight line between the two, with creases that the taut ridge and eave smooth out.
	roof(x: number, side: number, down: number, out: Vec3): Vec3 {
		const between = slackBetweenPoles(x);
		const slack = slackAlong(x);
		const top = ridgeHeight - ridgeSag * between;
		const eave = eaveHeight - eaveDrop * slack;
		const reach = eaveHalfWidth - eaveDraw * slack;
		const rise = top - eave;
		const slope = Math.hypot(rise, reach);
		const hang = Math.sin(Math.min(down, 1) * Math.PI);
		const crease = fbm2D(this._creases, x * creaseScale, side * (down + 1) * creaseScale, 3) * creaseDepth;
		const fold = pullFold(x, Math.max(0, 1 - down) * slope) * Math.min(1, down * 4);
		const outward = fold + hang * (crease - roofSag * (0.5 + 0.5 * between));
		return setVec3(
			out,
			x,
			lerp(top, eave, down) + (outward * reach) / slope,
			side * Math.max(0, reach * down + (outward * rise) / slope),
		);
	}

	// A point on the low wall under one eave, where `down` runs from 0 at the eave to 1 at the hem.
	wall(x: number, side: number, down: number, out: Vec3): Vec3 {
		const slack = slackAlong(x);
		this.roof(x, side, 1, out);
		const crease = fbm2D(this._creases, x * creaseScale * 2, side * (down + 4), 2) * creaseDepth;
		const bulge = Math.sin(down * Math.PI) * (wallBulge * slack + crease);
		const hem = tentHalfWidth - hemDraw * slack;
		return setVec3(out, x, lerp(out.y, -hemDepth, down), lerp(out.z, side * hem, down) + side * bulge);
	}

	// The rear panel, where `across` runs from -1 at one edge to 1 at the other. It bows outwards.
	rear(across: number, row: number, out: Vec3): Vec3 {
		const share = Math.abs(across);
		this.edge(-halfLength, across < 0 ? -1 : 1, row, out);
		const crease = fbm2D(this._creases, across * creaseScale, (row + 8) * creaseScale, 3) * creaseDepth;
		const bow = (rearBow * Math.sin(row * Math.PI) + crease) * (1 - share * share);
		return setVec3(out, -halfLength - bow, out.y, out.z * share);
	}

	// One door flap, where `across` runs from 0 at its free edge to 1 at the tent's. It is tied back partway up, so
	// its cloth gathers into folds there and spreads out a little below.
	flap(side: number, open: number, across: number, row: number, out: Vec3): Vec3 {
		this.edge(halfLength, side, row, out);
		const gather = smoothstep(doorTop, tieRow, row) * lerp(1, doorSpread, smoothstep(tieRow, 1, row));
		const inward = 1 - across;
		const folds = Math.sin(inward * flapFolds * Math.PI * 2) * flapFoldDepth;
		const turnOut = inward * flapTurnOut;
		return setVec3(out, halfLength + (folds + turnOut) * gather, out.y, out.z * lerp(across, 1, gather * open));
	}

	// A point on the edge of an end panel, where `row` runs from 0 at the ridge, around the eave, to 1 at the hem.
	private edge(x: number, side: number, row: number, out: Vec3): Vec3 {
		if (row < eaveRow)
			return this.roof(x, side, row / eaveRow, out);
		return this.wall(x, side, (row - eaveRow) / (1 - eaveRow), out);
	}
}

// A sheet of cloth with a point for each pair of coordinates from 0 to 1. Seen from its front, with the rows running
// downwards, its columns run from left to right.
function sheet(columns: number, rows: number, pointAt: (column: number, row: number, out: Vec3) => Vec3): BufferGeometry {
	const positions: number[] = [];
	const indices: number[] = [];
	const point = vec3();
	for (let row = 0; row <= rows; row++) {
		for (let column = 0; column <= columns; column++) {
			pointAt(column / columns, row / rows, point);
			positions.push(point.x, point.y, point.z);
		}
	}
	for (let row = 0; row < rows; row++) {
		for (let column = 0; column < columns; column++) {
			const a = row * (columns + 1) + column;
			const b = a + columns + 1;
			indices.push(a, b, a + 1, b, b + 1, a + 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();
	return geometry;
}

// A ridge tent's canvas with its ridge along X and its door at the +X end. The roof, walls and ends are separate
// sheets, so the ridge, eaves and corners keep crisp edges. Every sheet's front faces out of the tent.
export function createCanvasGeometry(seed: number): BufferGeometry {
	const shape = new CanvasShape(subSeed(seed, "canvas"));
	const roofEnd = halfLength + endOverhang;
	const sheets: BufferGeometry[] = [];
	for (const side of sides) {
		sheets.push(
			sheet(64, 20, (column, row, out) => shape.roof(side * lerp(-roofEnd, roofEnd, column), side, row * eaveOverhang, out)),
			sheet(64, 6, (column, row, out) => shape.wall(side * lerp(-halfLength, halfLength, column), side, row, out)),
		);
	}
	sheets.push(sheet(24, 24, (column, row, out) => shape.rear(lerp(-1, 1, column), row, out)));
	for (const { side, open } of doorFlaps)
		sheets.push(sheet(20, 28, (column, row, out) => shape.flap(side, open, side > 0 ? 1 - column : column, row, out)));
	return mergeGeometries(sheets);
}

function rod(from: Vector3, to: Vector3, radius: number, radialSegments: number): CylinderGeometry {
	const direction = new Vector3().subVectors(to, from);
	const geometry = new CylinderGeometry(radius, radius, direction.length(), radialSegments);
	geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()));
	const centre = new Vector3().addVectors(from, to).multiplyScalar(0.5);
	return geometry.translate(centre.x, centre.y, centre.z);
}

// The two upright poles and the pegs, which lean away from the pull of their ropes.
export function createTimberGeometry(random: SeededRandom): BufferGeometry {
	const poles = sides.map((end) => {
		const x = end * halfLength;
		return rod(new Vector3(x, poleFoot, 0), new Vector3(x + random.range(-0.02, 0.02), poleTop, 0), poleRadius, 8);
	});
	const pegs = guyRopes.map(({ from, peg }) => {
		const away = new Vector3(peg.x - from.x, 0, peg.z - from.z).normalize().multiplyScalar(pegLean);
		return rod(new Vector3(peg.x, pegFoot, peg.z).sub(away), new Vector3(peg.x, pegTop, peg.z).add(away), pegRadius, 5);
	});
	return mergeGeometries([...poles, ...pegs]);
}

export function createRopeGeometry(): BufferGeometry {
	return mergeGeometries(guyRopes.map(({ from, peg }) => rod(from, new Vector3(peg.x, pegTop / 2, peg.z), ropeRadius, 4)));
}

export function createGroundsheetGeometry(): BufferGeometry {
	return new BoxGeometry(tentLength - 0.1, 0.1, eaveHalfWidth * 2 - 0.1);
}

// A sleeping bag laid out along one side, seen through the open door.
export function createBeddingGeometry(): BufferGeometry {
	return new CapsuleGeometry(0.22, 1.2, 4, 12)
		.rotateZ(Math.PI / 2)
		.scale(1, 0.36, 1)
		.translate(0, 0.11, -0.36);
}
