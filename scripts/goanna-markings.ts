// Repaints the downloaded Komodo model's plain tan scales with a Rosenberg's goanna's markings: a dark body crossed by
// rows of pale spots, a tail banded dark and pale to the tip, and a pale belly. The scale detail of the original is
// kept by multiplying each new colour by the texture's own shading.
//
// The body textures are flat projections, so each texel maps straight back to a point on the animal: model Y runs
// from the tail tip (negative) to the snout, X is across the back and Z is height.

import type { Document, Material, Primitive, Texture } from "@gltf-transform/core";
import type Sharp from "sharp";

type Vector = readonly [number, number, number];
type Axis = 0 | 1 | 2;
type Triple = [number, number, number];
type Matrix = [Triple, Triple, Triple];
type Region = (typeof Region)[keyof typeof Region];

// How a texel's place in the texture gives its place along and across the animal, each as a + b·u + c·v.
interface Mapping {
	along: Vector;
	across: Vector;
}

const colours = {
	dark: [44, 39, 32],
	spot: [190, 172, 122],
	band: [168, 152, 108],
	belly: [196, 182, 146],
	claw: [58, 53, 45],
} as const satisfies Record<string, Vector>;

const axes = [0, 1, 2] as const;

const headStart = 3300;
const tailStart = 200;
const rowPeriod = 330;
const spotSpacing = 150;
const spotRadius = 60;
const headSpeckleSpacing = 110;
const headSpeckleRadius = 30;
const tailPeriod = 420;
const tailPaleShare = 0.3;
const edge = 30;
const limbSpeckleCell = 40;
const limbSpeckleRadius = 7;

// Node cannot run an enum, so this stands in for one.
const Region = {
	Side: "side",
	Top: "top",
	Belly: "belly",
	Limb: "limb",
	Claw: "claw",
} as const;

const regionOfMaterial: Readonly<Record<string, Region>> = {
	KOMOLEFT: Region.Side,
	KOMOTOP: Region.Top,
	KOMOBOTT: Region.Belly,
	KOMOCLAW: Region.Claw,
};

function hash(a: number, b: number): number {
	let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(from: number, to: number, value: number): number {
	const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
}

function mix(a: Vector, b: Vector, t: number): Vector {
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

// How much of a pale spot covers a point, for spots laid on a jittered grid of the given spacing.
function spots(along: number, across: number, rowSpacing: number, columnSpacing: number, radius: number): number {
	const row = Math.round(along / rowSpacing);
	let cover = 0;
	for (let r = row - 1; r <= row + 1; r++) {
		const offset = (r & 1) * columnSpacing * 0.5;
		const column = Math.round((across - offset) / columnSpacing);
		for (let c = column - 1; c <= column + 1; c++) {
			const centreAlong = r * rowSpacing + (hash(r, c) - 0.5) * rowSpacing * 0.25;
			const centreAcross = c * columnSpacing + offset + (hash(c, r + 7) - 0.5) * columnSpacing * 0.3;
			const size = radius * (0.75 + hash(r + 3, c) * 0.5);
			const distance = Math.hypot(along - centreAlong, across - centreAcross);
			const strength = 0.7 + hash(c + 5, r) * 0.3;
			cover = Math.max(cover, strength * (1 - smoothstep(size - edge, size, distance)));
		}
	}
	return cover;
}

function tailBand(along: number): number {
	const phase = (((tailStart - along) / tailPeriod) % 1 + 1) % 1;
	const half = tailPaleShare / 2;
	const distance = Math.abs(phase - 0.5);
	return 1 - smoothstep(half - edge / tailPeriod, half, distance);
}

function backColour(along: number, across: number): Vector {
	if (along > headStart)
		return mix(colours.dark, colours.spot, spots(along, across, headSpeckleSpacing, headSpeckleSpacing, headSpeckleRadius) * 0.8);
	if (along > tailStart)
		return mix(colours.dark, colours.spot, spots(along, across, rowPeriod, spotSpacing, spotRadius));
	const toTail = smoothstep(tailStart, tailStart - tailPeriod, along);
	const body = spots(along, across, rowPeriod, spotSpacing, spotRadius);
	return mix(colours.dark, colours.band, body * (1 - toTail) + tailBand(along) * toTail);
}

function bellyColour(along: number): Vector {
	if (along > tailStart)
		return mix(colours.belly, colours.dark, 0.12 * tailBand(along + tailPeriod / 2));
	return mix(colours.belly, colours.dark, 0.35 * (1 - tailBand(along)));
}

function limbColour(x: number, y: number): Vector {
	const cellX = Math.floor(x / limbSpeckleCell);
	const cellY = Math.floor(y / limbSpeckleCell);
	if (hash(cellX, cellY) > 0.55)
		return colours.dark;
	const centreX = (cellX + 0.2 + hash(cellY, cellX) * 0.6) * limbSpeckleCell;
	const centreY = (cellY + 0.2 + hash(cellX + 11, cellY) * 0.6) * limbSpeckleCell;
	const cover = 1 - smoothstep(limbSpeckleRadius - 2, limbSpeckleRadius, Math.hypot(x - centreX, y - centreY));
	return mix(colours.dark, colours.spot, cover * 0.8);
}

// Least-squares fit of a model coordinate as a + b·u + c·v over a primitive's vertices.
function fitPlane(primitive: Primitive, axis: Axis): Vector {
	const position = primitive.getAttribute("POSITION");
	const uv = primitive.getAttribute("TEXCOORD_0");
	if (!position || !uv)
		throw new Error("A mesh to repaint has no positions or texture coordinates.");

	const m: Matrix = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
	const r: Triple = [0, 0, 0];
	const p: Triple = [0, 0, 0];
	const t: [number, number] = [0, 0];
	for (let i = 0; i < position.getCount(); i++) {
		const target = position.getElement(i, p)[axis];
		const [u, v] = uv.getElement(i, t);
		const row: Vector = [1, u, v];
		for (const j of axes) {
			r[j] += row[j] * target;
			for (const k of axes)
				m[j][k] += row[j] * row[k];
		}
	}
	return solve(m, r);
}

function solve(m: Matrix, r: Triple): Vector {
	const a: Record<Axis, [...Triple, number]> = [[...m[0], r[0]], [...m[1], r[1]], [...m[2], r[2]]];
	for (const i of axes) {
		const pivot = a[i][i];
		for (const j of columnsFrom(i))
			a[i][j] /= pivot;
		for (const k of axes) {
			if (k === i)
				continue;

			const factor = a[k][i];
			for (const j of columnsFrom(i))
				a[k][j] -= factor * a[i][j];
		}
	}
	return [a[0][3], a[1][3], a[2][3]];
}

function columnsFrom(first: Axis): (Axis | 3)[] {
	return [0, 1, 2, 3].filter((column) => column >= first) as (Axis | 3)[];
}

// The limbs and claws have no simple projection, so their speckles are laid out in texture space, scaled as if the
// texture were 1024 texels wide.
function colourAt(region: Region, mapping: Mapping | null, x: number, y: number, width: number, height: number): Vector {
	if (region === Region.Claw)
		return colours.claw;
	if (!mapping)
		return limbColour(x * 1024 / width, y * 1024 / width);

	const u = (x + 0.5) / width;
	const v = (y + 0.5) / height;
	const along = mapping.along[0] + mapping.along[1] * u + mapping.along[2] * v;
	const across = mapping.across[0] + mapping.across[1] * u + mapping.across[2] * v;
	return region === Region.Belly ? bellyColour(along) : backColour(along, across);
}

function regionOf(material: Material): Region {
	return regionOfMaterial[material.getName()] ?? Region.Limb;
}

function imageOf(texture: Texture): Uint8Array {
	const image = texture.getImage();
	if (!image)
		throw new Error(`The texture ${texture.getName()} holds no image.`);

	return image;
}

// How light a texel is, from its red, green and blue in the given image.
function brightness(data: Uint8Array, i: number): number {
	return (data[i] ?? 0) * 0.3 + (data[i + 1] ?? 0) * 0.59 + (data[i + 2] ?? 0) * 0.11;
}

export async function paintGoannaMarkings(document: Document, sharp: typeof Sharp): Promise<void> {
	const textures = new Map<Texture, { region: Region; mapping: Mapping | null }>();
	for (const mesh of document.getRoot().listMeshes()) {
		for (const primitive of mesh.listPrimitives()) {
			const material = primitive.getMaterial();
			const texture = material?.getBaseColorTexture();
			if (!material || !texture || textures.has(texture))
				continue;
			const region = regionOf(material);
			const across = region === Region.Side ? 2 : 0;
			const mapping = region === Region.Limb || region === Region.Claw
				? null
				: { along: fitPlane(primitive, 1), across: fitPlane(primitive, across) };
			textures.set(texture, { region, mapping });
		}
	}

	for (const [texture, { region, mapping }] of textures) {
		const { data, info } = await sharp(imageOf(texture)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
		const { width, height } = info;
		let total = 0;
		for (let i = 0; i < data.length; i += 3)
			total += brightness(data, i);
		const mean = total / (data.length / 3);
		for (let y = 0; y < height; y++) {
			for (let x = 0; x < width; x++) {
				const i = (y * width + x) * 3;
				const shade = Math.min(1.5, Math.max(0.5, brightness(data, i) / mean));
				const colour = colourAt(region, mapping, x, y, width, height);
				for (const c of axes)
					data[i + c] = Math.min(255, Math.round(colour[c] * shade));
			}
		}
		const image = await sharp(data, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
		texture.setImage(new Uint8Array(image)).setMimeType("image/jpeg");
	}
}
