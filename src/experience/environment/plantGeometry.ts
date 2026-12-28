import { type BufferGeometry, Float32BufferAttribute } from "three/webgpu";
import { frondBladeStart, frondDroop, frondOutline, frondPoint, sprayBend, stemTaper } from "../procedural/plantForms";
import { vec3 } from "../shared/vec3";
import { type MeshBuffers, toGeometry } from "./geometry";

type StripPoint = readonly [x: number, y: number, z: number, u: number, v: number];

// Adds a strip of rows of points, with the same number in each row.
function addStrip({ positions, uvs, indices }: MeshBuffers, rows: readonly (readonly StripPoint[])[]): void {
	const first = positions.length / 3;
	const across = rows[0]?.length ?? 0;
	for (const [x, y, z, u, v] of rows.flat()) {
		positions.push(x, y, z);
		uvs.push(u, v);
	}
	for (let row = 0; row < rows.length - 1; row++) {
		for (let column = 0; column < across - 1; column++) {
			const a = first + row * across + column;
			const b = a + across;
			indices.push(a, a + 1, b, b, a + 1, b + 1);
		}
	}
}

const bladeSegments = 6;
const stalkSegments = 3;
// The image's own short stalk ends here, where its lowest leaflets start. The long bare stalk below the blade is drawn
// with a thin strip from the middle of it.
const stalkTop = 0.06;
const stalkFrom = 0.01;
const stalkHalfWidth = 0.01;
// A frond's width is about this share of its height, which turns a share of its width into a share of its height.
const widthToHeight = 0.87;

function frondV(along: number): number {
	return stalkTop + (1 - stalkTop) * along;
}

// A frond with its reach, height and the width that shows all 1. The midrib rises along +Y and arches out along +X, and
// the two sides of the blade droop from it. Two crossed ribbons make the stalk, so it shows from every side.
export function createFrondGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	const point = vec3();
	const droop = frondDroop * 0.5 * widthToHeight;
	addStrip(buffers, Array.from({ length: bladeSegments + 1 }, (_, i) => {
		const along = i / bladeSegments;
		const { x, y } = frondPoint(frondBladeStart + (1 - frondBladeStart) * along, point);
		const v = frondV(along);
		const side = frondOutline(v) / 2;
		const low = y - droop * side * 2;
		return [[x, low, -side, 0.5 - side, v], [x, y, 0, 0.5, v], [x, low, side, 0.5 + side, v]] as const;
	}));
	for (const turned of [false, true]) {
		addStrip(buffers, Array.from({ length: stalkSegments + 1 }, (_, i) => {
			const along = i / stalkSegments;
			const { x, y } = frondPoint(frondBladeStart * along, point);
			const v = stalkFrom + (stalkTop - stalkFrom) * along;
			const out = turned ? stalkHalfWidth : 0;
			const aside = turned ? 0 : stalkHalfWidth;
			return [
				[x - out, y, -aside, 0.5 - stalkHalfWidth, v],
				[x + out, y, aside, 0.5 + stalkHalfWidth, v],
			] as const;
		}));
	}
	return toGeometry(buffers);
}

const spraySegments = 3;

// A card of length and width 1 that grows along +X from its base, with its sides a little lower than its middle and its
// tip curving down, so it never looks like a flat sign.
export function createSprayGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	addStrip(buffers, Array.from({ length: spraySegments + 1 }, (_, i) => {
		const along = i / spraySegments;
		const bent = -sprayBend * along * along;
		return [
			[along, bent - sprayBend / 2, -0.5, 0, along],
			[along, bent, 0, 0.5, along],
			[along, bent - sprayBend / 2, 0.5, 1, along],
		] as const;
	}));
	return toGeometry(buffers);
}

const stemSides = 6;

// A length of stem along +X, of radius 1 at its base and thinner at its tip by the share that the next length starts
// with. Its v runs along it. Its normals point straight out from its axis, ignoring the taper, so that lengths of
// different sizes shade alike where they join.
export function createPlantStemGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	const normals: number[] = [];
	addStrip(buffers, [0, 1].map((along) => Array.from({ length: stemSides + 1 }, (_, side) => {
		const angle = (side / stemSides) * Math.PI * 2;
		const radius = along === 0 ? 1 : stemTaper;
		normals.push(0, Math.cos(angle), Math.sin(angle));
		return [along, Math.cos(angle) * radius, Math.sin(angle) * radius, side / stemSides, along] as const;
	})));
	const geometry = toGeometry(buffers);
	geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
	return geometry;
}
