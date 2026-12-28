import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BufferGeometry, CircleGeometry, Float32BufferAttribute, IcosahedronGeometry, Shape, ShapeGeometry } from "three/webgpu";
import { fungusGillsFrom, fungusTopFrom } from "../materials/FungusMaterial";
import { fungusStemLift, fungusStemRoot } from "../procedural/fungusForm";
import type { RockShape } from "../procedural/rockForms";
import { rootNominalRadius, stubCentre, stubRadius, stubSides } from "../procedural/stubShape";
import { stumpBuried, stumpCut, stumpProfile, stumpSides, stumpWobble } from "../procedural/stumpForm";
import {
	type BranchForm,
	branchPoint,
	branchRadius,
	branchRadiusAt,
	branchRings,
	branchSwayHeight,
	canopyHang,
	type TreeForm,
	trunkPoint,
	trunkRadius,
	trunkRings,
	trunkSides,
} from "../procedural/treeForms";
import { crossVec3, normaliseVec3, setVec3, subtractVec3, type Vec3, vec3 } from "../shared/vec3";
import { CardAnchor } from "../types/CardAnchor";

export interface MeshBuffers {
	positions: number[];
	uvs: number[];
	indices: number[];
	// Pairs of vertex indices that share a position on a tube's texture seam, which toGeometry gives one normal.
	seams: [number, number][];
}

interface TrunkBuffers extends MeshBuffers {
	bark: number[];
}

// Per vertex of a trunk: x is 1 on a branch and 0 on the trunk. On a branch y is the distance along it, measured in
// its circumference where it leaves the trunk, since world height barely changes along a level branch. On the trunk
// y is the trunk's circumference in geometry units, without its flare and taper, which BarkMaterial scales by the
// tree's width. One value for the whole trunk keeps the bark running straight up it.
export const barkAttribute = "bark";
// Shifts each branch's bark along by a different amount, so neighbouring branches don't start on the same detail.
const branchBarkOffset = 0.618;

export const trunkVertexCount = (trunkRings + 1) * (trunkSides + 1);
const branchSides = 6;
export const branchVertexCount = (branchRings + 1) * (branchSides + 1);

// Appends a tube that follows a centreline, closing nothing; the ends are hidden in the ground or the canopy.
function appendTube(
	buffers: MeshBuffers,
	rings: number,
	sides: number,
	centre: (t: number, out: Vec3) => Vec3,
	radius: (t: number) => number,
	vStart: number,
	vEnd: number,
): void {
	const first = buffers.positions.length / 3;
	const point = vec3();
	const previous = vec3();
	const next = vec3();
	const tangent = vec3();
	const across = vec3();
	const around = vec3();

	centre(0, point);
	centre(1, next);
	normaliseVec3(subtractVec3(tangent, next, point));
	const reference = Math.abs(tangent.y) > 0.7 ? vec3(1, 0, 0) : vec3(0, 1, 0);

	for (let ring = 0; ring <= rings; ring++) {
		const t = ring / rings;
		centre(t, point);
		centre(Math.max(0, t - 0.01), previous);
		centre(Math.min(1, t + 0.01), next);
		normaliseVec3(subtractVec3(tangent, next, previous));
		normaliseVec3(crossVec3(across, tangent, reference));
		crossVec3(around, tangent, across);
		const ax = across.x;
		const ay = across.y;
		const az = across.z;
		const bx = around.x;
		const by = around.y;
		const bz = around.z;
		const r = radius(t);
		for (let side = 0; side <= sides; side++) {
			const angle = (side / sides) * Math.PI * 2;
			const c = Math.cos(angle);
			const s = Math.sin(angle);
			buffers.positions.push(point.x + (ax * c + bx * s) * r, point.y + (ay * c + by * s) * r, point.z + (az * c + bz * s) * r);
			buffers.uvs.push(side / sides, vStart + (vEnd - vStart) * t);
		}
		const seam = first + ring * (sides + 1);
		buffers.seams.push([seam, seam + sides]);
	}

	for (let ring = 0; ring < rings; ring++) {
		for (let side = 0; side < sides; side++) {
			const a = first + ring * (sides + 1) + side;
			const b = a + sides + 1;
			buffers.indices.push(a, a + 1, b, b, a + 1, b + 1);
		}
	}
}

export function toGeometry(buffers: MeshBuffers): BufferGeometry {
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(buffers.positions, 3));
	geometry.setAttribute("uv", new Float32BufferAttribute(buffers.uvs, 2));
	geometry.setIndex(buffers.indices);
	geometry.computeVertexNormals();
	joinSeams(geometry, buffers.seams);
	return geometry;
}

// Each seam vertex takes its normal from the faces on its own side only, so the pair is given their average, or the
// lighting jumps along the seam.
function joinSeams(geometry: BufferGeometry, seams: readonly (readonly [number, number])[]): void {
	const normal = geometry.getAttribute("normal");
	for (const [a, b] of seams) {
		const x = normal.getX(a) + normal.getX(b);
		const y = normal.getY(a) + normal.getY(b);
		const z = normal.getZ(a) + normal.getZ(b);
		const length = Math.hypot(x, y, z);
		if (length === 0)
			continue;

		normal.setXYZ(a, x / length, y / length, z / length);
		normal.setXYZ(b, x / length, y / length, z / length);
	}
}

// Lengths along a branch's centreline at each ring, from 0 at the trunk.
function branchRingLengths(form: TreeForm, branch: BranchForm): number[] {
	const lengths = [0];
	const previous = branchPoint(form, branch, 0, vec3());
	const point = vec3();
	for (let ring = 1; ring <= branchRings; ring++) {
		branchPoint(form, branch, ring / branchRings, point);
		const step = Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z);
		lengths.push((lengths[ring - 1] ?? 0) + step);
		setVec3(previous, point.x, point.y, point.z);
	}
	return lengths;
}

// A unit-height eucalypt: a flared, tapering, gently bending trunk with thin, crooked, upswept branches. The uv v
// coordinate runs 0 at the base to 1 at the crown, which the sway shader uses as a height factor.
export function createTrunkGeometry(form: TreeForm): BufferGeometry {
	const buffers: TrunkBuffers = { positions: [], uvs: [], indices: [], seams: [], bark: [] };
	appendTube(buffers, trunkRings, trunkSides, (t, out) => trunkPoint(form, t, out), (t) => trunkRadius(form, t), 0, 1);
	const trunkCircumference = 2 * Math.PI * form.radiusRatio;
	for (let i = 0; i < trunkVertexCount; i++)
		buffers.bark.push(0, trunkCircumference);

	form.branches.forEach((branch, index) => {
		const baseRadius = branchRadius(form, branch);
		appendTube(
			buffers,
			branchRings,
			branchSides,
			(t, out) => branchPoint(form, branch, t, out),
			(t) => branchRadiusAt(form, branch, t),
			branchSwayHeight(branch, 0),
			branchSwayHeight(branch, 1),
		);
		const circumference = 2 * Math.PI * baseRadius;
		const offset = (index * branchBarkOffset) % 1;
		for (const length of branchRingLengths(form, branch)) {
			for (let side = 0; side <= branchSides; side++)
				buffers.bark.push(1, offset + length / circumference);
		}
	});
	const geometry = toGeometry(buffers);
	geometry.setAttribute(barkAttribute, new Float32BufferAttribute(buffers.bark, 2));
	return geometry;
}

// A unit rock: a subdivided icosahedron, welded so it shades smoothly, pushed about by noise and flattened
// underneath.
export function createRockGeometry(shape: RockShape): BufferGeometry {
	const sphere = new IcosahedronGeometry(1, 4);
	sphere.deleteAttribute("normal");
	sphere.deleteAttribute("uv");
	const geometry = mergeVertices(sphere);
	sphere.dispose();
	const point = vec3();
	const position = geometry.getAttribute("position");
	for (let i = 0; i < position.count; i++) {
		shape(setVec3(point, position.getX(i), position.getY(i), position.getZ(i)), point);
		position.setXYZ(i, point.x, point.y, point.z);
	}
	geometry.computeVertexNormals();
	return geometry;
}

// Two crossed quads. Anchored at the bottom for grass; hanging from near the top for canopy clusters.
export function createCrossedCardsGeometry(anchor: CardAnchor): BufferGeometry {
	const bottom = anchor === CardAnchor.Base ? 0 : canopyHang - 1;
	const top = bottom + 1;
	const positions: number[] = [];
	const uvs: number[] = [];
	const indices: number[] = [];
	for (let card = 0; card < 2; card++) {
		const angle = (card * Math.PI) / 2;
		const dx = Math.cos(angle) * 0.5;
		const dz = Math.sin(angle) * 0.5;
		const first = card * 4;
		positions.push(-dx, bottom, -dz, dx, bottom, dz, dx, top, dz, -dx, top, -dz);
		uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
		indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
	}
	return toGeometry({ positions, uvs, indices, seams: [] });
}

// The ghost fungus cap's outline from the point of its funnel, out under the cap through the gills, round the rim and
// across the top to the middle of its sunken centre, as radius, height and the profile's v coordinate.
const fungusTipHeight = 0.1;
const fungusCapProfile: readonly (readonly [number, number, number])[] = [
	[0.08, fungusTipHeight, fungusGillsFrom],
	[0.25, 0.18, 0.27],
	[0.45, 0.26, 0.34],
	[0.66, 0.33, 0.42],
	[0.86, 0.39, 0.5],
	[0.98, 0.43, 0.56],
	[1, 0.47, fungusTopFrom],
	[0.93, 0.5, 0.66],
	[0.72, 0.46, 0.75],
	[0.48, 0.39, 0.84],
	[0.24, 0.32, 0.92],
	[0, 0.29, 1],
];
const fungusSides = 24;
// The cap's centre sits this far along +X from the foot of the stem, as a share of its radius, so it clears the wood.
const fungusReach = 0.8;
// The cap is a fan, narrower outwards from the wood than across.
const fungusFan = 0.75;
// The stem curves up from just inside the wood, pulled towards a point this far out at the height of its foot.
const fungusStemFoot = -0.15;
const fungusStemBend = 0.6;
// One ring for the straight run inside the wood, and the rest round the curve.
const fungusStemRings = 7;
const fungusStemRootShare = 1 / fungusStemRings;
const fungusStemSides = 6;

// A unit ghost fungus of cap radius 1: a fan-shaped funnel with a wavy, inrolled rim, on a stem that leaves the wood
// sideways at the origin, in along -X, and curves up into the point of the funnel.
export function createFungusGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	const rows = fungusCapProfile.length;
	for (const [radius, height, v] of fungusCapProfile) {
		const wave = radius * radius;
		for (let side = 0; side <= fungusSides; side++) {
			const angle = (side / fungusSides) * Math.PI * 2;
			const reach = radius * (1 + wave * (0.1 * Math.sin(3 * angle + 0.7) + 0.06 * Math.sin(5 * angle + 2)));
			const y = height + wave * (0.07 * Math.sin(4 * angle + 1) + 0.03 * Math.sin(9 * angle + 0.4));
			buffers.positions.push(fungusReach + Math.cos(angle) * reach * fungusFan, y, Math.sin(angle) * reach);
			buffers.uvs.push(side / fungusSides, v);
		}
		const seam = buffers.positions.length / 3 - fungusSides - 1;
		buffers.seams.push([seam, seam + fungusSides]);
	}
	for (let row = 0; row < rows - 1; row++) {
		for (let side = 0; side < fungusSides; side++) {
			const a = row * (fungusSides + 1) + side;
			const b = a + fungusSides + 1;
			buffers.indices.push(a, b, a + 1, b, b + 1, a + 1);
		}
	}
	// A straight run from the root, then a quadratic curve that leaves the wood level and turns up into the funnel,
	// ending just inside it.
	const curve = (t: number) => Math.max(0, (t - fungusStemRootShare) / (1 - fungusStemRootShare));
	const stem = (t: number, out: Vec3) => {
		if (t < fungusStemRootShare)
			return setVec3(out, fungusStemRoot + (fungusStemFoot - fungusStemRoot) * (t / fungusStemRootShare), fungusStemLift, 0);

		const s = curve(t);
		return setVec3(
			out,
			fungusStemFoot * (1 - s) * (1 - s) + 2 * fungusStemBend * s * (1 - s) + fungusReach * s * s,
			fungusStemLift * (1 - s * s) + (fungusTipHeight + 0.03) * s * s,
			0,
		);
	};
	appendTube(buffers, fungusStemRings, fungusStemSides, stem, (t) => 0.13 - 0.03 * curve(t), 0, fungusGillsFrom - 0.04);
	return toGeometry(buffers);
}

const fungusPoolSides = 24;
// The disc on the bark, as a share of the pool's radius, and the height of its middle.
const fungusPoolBarkSize = 0.8;
const fungusPoolBarkHeight = 0.35;
// The disc on the ground reaches this far out from the bark, as a share of the pool's radius, past its middle.
const fungusPoolGroundReach = 0.4;

// The pool of light under a ghost fungus cluster, of unit radius: a disc lying on the ground and one standing against
// the bark behind the caps, facing +X away from the wood. The origin is at the foot of the bark.
export function createFungusPoolGeometry(): BufferGeometry {
	const ground = new CircleGeometry(1, fungusPoolSides).rotateX(-Math.PI / 2).translate(fungusPoolGroundReach, 0, 0);
	const bark = new CircleGeometry(fungusPoolBarkSize, fungusPoolSides).rotateY(Math.PI / 2).translate(0, fungusPoolBarkHeight, 0);
	const pool = mergeGeometries([ground, bark]);
	ground.dispose();
	bark.dispose();
	if (!pool)
		throw new Error("The fungus pool's discs have different attributes and cannot be merged.");
	return pool;
}

// A root of unit length along X, from -0.5 to 0.5, with the nominal radius at its thick start. It tapers, humps a
// little and wanders from side to side so it reads as grown rather than laid. Instances stretch it to length along
// X and scale its thickness across, which leaves the wander about the same size in metres.
export function createRootGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	const centre = (t: number, out: Vec3) => setVec3(
		out,
		t - 0.5,
		Math.sin(Math.PI * t) * 0.02,
		Math.sin(t * 9.1) * 0.05 + Math.sin(t * 23.7 + 1.3) * 0.015,
	);
	appendTube(buffers, 24, 7, centre, (t) => rootNominalRadius * (1 - 0.65 * t), 0, 1);
	return toGeometry(buffers);
}

const stubRings = 16;
const twigRings = 10;
const twigSides = 6;
// A twig's thickness where it leaves the stub, as a share of the stub's there.
const twigThickness = 0.5;

// A side twig on a dead stub, in the stub's geometry space. It leaves the stub's centreline at `at` along it, pointing
// forward along the stub, up and sideways in the given proportions, and curves by `bend`, as a share of its length,
// towards `curl` (forward, up and sideways again).
interface StubTwig {
	at: number;
	forward: number;
	rise: number;
	side: number;
	length: number;
	bend: number;
	curl: readonly [number, number, number];
}

// The stub shapes: one bare and two with side twigs. Twigs leave the stub between the trunk and the seat and point
// out sideways, so they stay clear of an animal perched on top.
export const stubForms: readonly (readonly StubTwig[])[] = [
	[],
	[{ at: 0.4, forward: 0.7, rise: 0.3, side: 1, length: 0.3, bend: 0.2, curl: [0.4, 1, -0.3] }],
	[
		{ at: 0.28, forward: 0.5, rise: 0.4, side: -1, length: 0.32, bend: 0.18, curl: [1, 0, 0.3] },
		{ at: 0.48, forward: 0.6, rise: 0.15, side: 1, length: 0.24, bend: 0.2, curl: [0, 1, 0] },
	],
];

// Marks a tube's vertices as branch bark, running along it by its length in its base circumference, in geometry units.
// Instances stretch a stub to each perch's length and thickness, so the bark on an unusually long or thin one
// stretches a little.
function pushBarkRings(buffers: TrunkBuffers, rings: number, sides: number, length: number, baseRadius: number): void {
	const circumference = 2 * Math.PI * baseRadius;
	for (let ring = 0; ring <= rings; ring++) {
		for (let side = 0; side <= sides; side++)
			buffers.bark.push(1, (ring / rings) * length / circumference);
	}
}

// A dead stub on a trunk, sized as a root is (see writeRoot), but nearly straight, with one gentle bend, and closing to
// a blunt, broken end. It keeps a root's rise, and its taper as far as the seat, where a perching animal rests on it,
// then keeps the seat's thickness, so a seat pushed further out is just as thick. Twigs curve, swell and end in a break. Its uv v is
// 0 throughout, which the bark material reads as the foot of a tree: rough bark that never sways, since animals sit
// on it and its tree's sway does not reach it.
export function createStubGeometry(twigs: readonly StubTwig[]): BufferGeometry {
	const buffers: TrunkBuffers = { positions: [], uvs: [], indices: [], seams: [], bark: [] };
	appendTube(buffers, stubRings, stubSides, stubCentre, stubRadius, 0, 0);
	pushBarkRings(buffers, stubRings, stubSides, 1, rootNominalRadius);

	twigs.forEach((twig, index) => {
		const start = stubCentre(twig.at, vec3());
		const direction = normaliseVec3(vec3(twig.forward, twig.rise, twig.side));
		const curl = normaliseVec3(vec3(...twig.curl));
		const base = stubRadius(twig.at) * twigThickness;
		// The curve grows with the square of the distance out, and a small wobble keeps it from looking turned.
		const centre = (t: number, out: Vec3) => {
			const along = twig.length * t;
			const bent = twig.bend * twig.length * t * t;
			const wobble = Math.sin(t * 9 + index * 2.3) * base * 0.3;
			return setVec3(
				out,
				start.x + direction.x * along + curl.x * bent,
				start.y + direction.y * along + curl.y * bent + wobble,
				start.z + direction.z * along + curl.z * bent - wobble,
			);
		};
		// Knobbly swellings along it, tapering to a broken end rather than a point.
		const radius = (t: number) => base
			* (1 - 0.55 * t)
			* (1 + 0.18 * Math.sin(t * 17 + index * 1.7))
			* Math.sqrt(Math.max(0, 1 - t ** 16));
		appendTube(buffers, twigRings, twigSides, centre, radius, 0, 0);
		pushBarkRings(buffers, twigRings, twigSides, twig.length, base);
	});

	const geometry = toGeometry(buffers);
	geometry.setAttribute(barkAttribute, new Float32BufferAttribute(buffers.bark, 2));
	return geometry;
}

// A unit arrow in the XY plane pointing up +Y, facing +Z: a shaft with a broad triangular head.
export function createArrowGeometry(): BufferGeometry {
	const shape = new Shape();
	shape.moveTo(-0.12, -0.5);
	shape.lineTo(0.12, -0.5);
	shape.lineTo(0.12, 0.05);
	shape.lineTo(0.4, 0.05);
	shape.lineTo(0, 0.5);
	shape.lineTo(-0.4, 0.05);
	shape.lineTo(-0.12, 0.05);
	shape.closePath();
	return new ShapeGeometry(shape);
}

// The stump's rings as shares of its height, from below the ground up to the cut.
const stumpRings = [-stumpBuried, 0, 0.06, 0.15, 0.3, 0.55, 1];
const stumpTopRings = [0.5, 1];

// A point on a stump's sloping cut, at a share of the way out from its middle to its bark.
function pushStumpCut(buffers: MeshBuffers, angle: number, out: number): void {
	const reach = out * stumpWobble(angle);
	buffers.positions.push(Math.cos(angle) * reach, stumpCut(angle, out), Math.sin(angle) * reach);
}

// A unit stump: radius 1 at the cut and height 1, flaring towards the ground. Instances scale it to their radius and
// height. Its bark runs around it as a trunk's does, and it never sways.
export function createStumpGeometry(): BufferGeometry {
	const buffers: TrunkBuffers = { positions: [], uvs: [], indices: [], seams: [], bark: [] };
	stumpRings.forEach((t, ring) => {
		const radius = stumpProfile(t);
		const first = buffers.positions.length / 3;
		for (let side = 0; side <= stumpSides; side++) {
			const angle = (side / stumpSides) * Math.PI * 2;
			if (ring === stumpRings.length - 1)
				pushStumpCut(buffers, angle, 1);
			else
				buffers.positions.push(Math.cos(angle) * radius * stumpWobble(angle), t, Math.sin(angle) * radius * stumpWobble(angle));
			buffers.uvs.push(side / stumpSides, 0);
			buffers.bark.push(0, Math.PI * 2);
		}
		buffers.seams.push([first, first + stumpSides]);
	});
	for (let ring = 0; ring < stumpRings.length - 1; ring++) {
		for (let side = 0; side < stumpSides; side++) {
			const a = ring * (stumpSides + 1) + side;
			const b = a + stumpSides + 1;
			buffers.indices.push(a, b, a + 1, b, b + 1, a + 1);
		}
	}
	const geometry = toGeometry(buffers);
	geometry.setAttribute(barkAttribute, new Float32BufferAttribute(buffers.bark, 2));
	return geometry;
}

// The sawn top of a unit stump, which meets the top of its bark. Its uv runs out from the middle along x, from 0 to 1
// at the bark, and around it along y.
export function createStumpTopGeometry(): BufferGeometry {
	const buffers: MeshBuffers = { positions: [], uvs: [], indices: [], seams: [] };
	buffers.positions.push(0, 1, 0);
	buffers.uvs.push(0, 0);
	for (const out of stumpTopRings) {
		const first = buffers.positions.length / 3;
		for (let side = 0; side <= stumpSides; side++) {
			pushStumpCut(buffers, (side / stumpSides) * Math.PI * 2, out);
			buffers.uvs.push(out, side / stumpSides);
		}
		buffers.seams.push([first, first + stumpSides]);
	}
	for (let side = 0; side < stumpSides; side++)
		buffers.indices.push(0, side + 2, side + 1);
	for (let ring = 0; ring < stumpTopRings.length - 1; ring++) {
		for (let side = 0; side < stumpSides; side++) {
			const a = 1 + ring * (stumpSides + 1) + side;
			const b = a + stumpSides + 1;
			buffers.indices.push(a, a + 1, b, b, a + 1, b + 1);
		}
	}
	return toGeometry(buffers);
}
