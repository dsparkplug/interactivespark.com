import { shelterRadius } from "../discoveries/shelterLayout";
import { clamp } from "../shared/math";
import { copyVec3, distanceVec3, setVec3, subtractVec3, type Vec3, vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk, RockInstance, RootInstance, StumpInstance, TimberInstance, TreeInstance } from "../types/ForestChunk";
import { stubPoint, twigReach, twigsFrom } from "./stubShape";
import { stumpCutTop, stumpRadius } from "./stumpForm";
import {
	branchPoint,
	branchRadiusAt,
	branchRings,
	drawnTrunkRadius,
	type TreeForm,
	treeFormOf,
	treeForms,
	treeLocalToWorld,
	trunkPoint,
} from "./treeForms";

// Branches reach no more than about this fraction of a tree's height out from its trunk, lean included.
export const treeReach = 0.5;

// No trunk's flared base is wider than this.
const trunkBulk = 3;

// Nothing is placed just above a stump's cut, so nothing seems to rest on it. A stump is an obstacle up to this share
// of its height.
const stumpClearTop = stumpCutTop + 0.04;

// A stub's first part, as a share of its length, is inside its own trunk.
const stubInTrunk = 0.1;
// A stub's bends stay within this many times its radius of the straight line through its middle.
const stubBend = 1;

const worldStart = vec3();
const worldEnd = vec3();
const stubStart = vec3();
const twigStart = vec3();
const stubTip = vec3();
const outwards = vec3();

// The drawn bark's distance from the trunk's centreline at a height above the tree's base, flare included, measured
// to the corners of its sides.
export function barkRadius(tree: TreeInstance, form: TreeForm, height: number): number {
	return drawnTrunkRadius(form, height / tree.height) * tree.height * tree.girth;
}

// The trunk's centreline at a height above the tree's base, which is sunk below the ground, with its bend and lean.
export function trunkCentreAt(tree: TreeInstance, form: TreeForm, height: number, out: Vec3): Vec3 {
	return treeLocalToWorld(tree, trunkPoint(form, clamp(height / tree.height, 0, 1), out), out);
}

// Horizontal distance from a point to the centreline of a length of wood or timber, seen from above.
export function horizontalDistanceToLength(piece: RootInstance | TimberInstance, x: number, z: number): number {
	const alongX = Math.cos(piece.yaw);
	const alongZ = -Math.sin(piece.yaw);
	const reach = (piece.length / 2) * Math.cos(piece.pitch);
	const t = clamp((x - piece.x) * alongX + (z - piece.z) * alongZ, -reach, reach);
	return Math.hypot(x - piece.x - alongX * t, z - piece.z - alongZ * t);
}

// Whether a circle on the ground keeps clear of the flared bases of some trunks.
export function clearOfTrunks(trees: readonly TreeInstance[], x: number, z: number, radius: number, except?: TreeInstance): boolean {
	for (const tree of trees) {
		if (tree !== except && Math.hypot(x - tree.x, z - tree.z) < barkRadius(tree, treeFormOf(tree), 0) + radius)
			return false;
	}
	return true;
}

export function clearOfRocks(rocks: readonly RockInstance[], x: number, z: number, radius: number): boolean {
	for (const rock of rocks) {
		if (Math.hypot(x - rock.x, z - rock.z) < rock.size + radius)
			return false;
	}
	return true;
}

function stumpFoot(stump: StumpInstance, x: number, z: number): number {
	return stumpRadius(stump, 0, Math.atan2(z - stump.z, x - stump.x));
}

// Whether a circle keeps clear of a stump's flared foot, or of the whole stump by starting above its cut.
export function clearOfStump(stump: StumpInstance, x: number, z: number, radius: number, low = -Infinity): boolean {
	return low >= stump.y + stump.height * stumpClearTop
		|| Math.hypot(x - stump.x, z - stump.z) >= stumpFoot(stump, x, z) + radius;
}

// Whether a circle on the ground keeps clear of the flared feet of some stumps.
export function clearOfStumps(stumps: readonly StumpInstance[], x: number, z: number, radius: number): boolean {
	return stumps.every((stump) => clearOfStump(stump, x, z, radius));
}

const spotsOnGround: ReadonlySet<AnchorKind> = new Set([AnchorKind.Ground, AnchorKind.TreeBase, AnchorKind.Clearing, AnchorKind.Roadside]);

// Whether a circle on the ground keeps clear of the body at every spot on the ground. A roadside spot is the middle of a
// bus shelter, so the whole shelter counts.
export function clearOfSpots(anchors: readonly DiscoveryAnchor[], x: number, z: number, radius: number, bodyClearance: number): boolean {
	for (const { kind, x: spotX, z: spotZ } of anchors) {
		const body = kind === AnchorKind.Roadside ? shelterRadius : bodyClearance;
		if (spotsOnGround.has(kind) && Math.hypot(x - spotX, z - spotZ) < body + radius)
			return false;
	}
	return true;
}

// Whether a circle on the ground keeps clear of every trunk's flared base, stump, rock and dead stub in the chunk. A stub is
// overhead, where a body is narrower than its footprint, so it can be given a smaller clearance.
export function standsClear(
	chunk: ForestChunk,
	x: number,
	z: number,
	radius: number,
	except?: TreeInstance,
	perchClearance = radius,
): boolean {
	if (!clearOfTrunks(chunk.trees, x, z, radius, except)
			|| !clearOfRocks(chunk.rocks, x, z, radius)
			|| !clearOfStumps(chunk.stumps, x, z, radius))
		return false;

	for (const perch of chunk.perches) {
		if (horizontalDistanceToLength(perch, x, z) < perch.radius + perchClearance)
			return false;
	}
	return true;
}

// Whether a circle on the ground keeps clear of the roots, boardwalk timbers and marker posts on the trail.
export function clearOfTrailFeatures(chunk: Pick<ForestChunk, "roots" | "timber" | "markerPosts">, x: number, z: number, radius: number): boolean {
	for (const root of chunk.roots) {
		if (horizontalDistanceToLength(root, x, z) < root.radius + radius)
			return false;
	}
	return clearOfTimber(chunk.timber, x, z, radius) && clearOfTimber(chunk.markerPosts, x, z, radius);
}

function clearOfTimber(timbers: readonly TimberInstance[], x: number, z: number, radius: number): boolean {
	for (const timber of timbers) {
		if (horizontalDistanceToLength(timber, x, z) < timber.width / 2 + radius)
			return false;
	}
	return true;
}

// How far a point on the ground is from the nearest trunk's flared base, stump, rock or trail feature in a chunk, up to
// a limit. A circle any larger than this would fail standsClear or clearOfTrailFeatures.
export function roomAround(chunk: ForestChunk, x: number, z: number, limit: number, except?: TreeInstance): number {
	let room = limit;
	for (const tree of chunk.trees) {
		if (tree !== except && Math.abs(tree.x - x) < limit + trunkBulk)
			room = Math.min(room, Math.hypot(x - tree.x, z - tree.z) - barkRadius(tree, treeFormOf(tree), 0));
	}
	for (const rock of chunk.rocks)
		room = Math.min(room, Math.hypot(x - rock.x, z - rock.z) - rock.size);
	for (const stump of chunk.stumps)
		room = Math.min(room, Math.hypot(x - stump.x, z - stump.z) - stumpFoot(stump, x, z));
	for (const root of chunk.roots)
		room = Math.min(room, horizontalDistanceToLength(root, x, z) - root.radius);
	for (const timber of [...chunk.timber, ...chunk.markerPosts])
		room = Math.min(room, horizontalDistanceToLength(timber, x, z) - timber.width / 2);
	return Math.max(0, room);
}

export function distanceToSegment(point: Vec3, start: Vec3, end: Vec3): number {
	const dx = end.x - start.x;
	const dy = end.y - start.y;
	const dz = end.z - start.z;
	const lengthSquared = dx * dx + dy * dy + dz * dz;
	const projection = (point.x - start.x) * dx + (point.y - start.y) * dy + (point.z - start.z) * dz;
	const t = lengthSquared === 0 ? 0 : clamp(projection / lengthSquared, 0, 1);
	return Math.hypot(point.x - start.x - dx * t, point.y - start.y - dy * t, point.z - start.z - dz * t);
}

// Whether a sphere keeps clear of a dead stub's own wood, from a share of its length to its broken end. Its curve stays
// within `stubBend` of the straight line between its ends, so it counts as a straight length that much thicker.
export function clearOfStubWood(perch: Readonly<RootInstance>, point: Readonly<Vec3>, radius: number, from = 0): boolean {
	stubPoint(perch, from, stubStart);
	stubPoint(perch, 1, stubTip);
	return distanceToSegment(point, stubStart, stubTip) >= perch.radius * (1 + stubBend) + radius;
}

// Whether a sphere keeps clear of a dead stub and its side twigs. Its twigs point away from the trunk, so
// nothing nearer the trunk than where they start can meet them.
export function clearOfStub(perch: Readonly<RootInstance>, point: Readonly<Vec3>, radius: number): boolean {
	if (Math.hypot(point.x - perch.x, point.z - perch.z) >= perch.length / 2 + perch.radius * (twigReach + stubBend) + radius)
		return true;

	if (!clearOfStubWood(perch, point, radius, stubInTrunk))
		return false;

	stubPoint(perch, twigsFrom, twigStart);
	stubPoint(perch, 1, stubTip);
	subtractVec3(outwards, stubTip, twigStart);
	const pastStart = (point.x - twigStart.x) * outwards.x + (point.y - twigStart.y) * outwards.y + (point.z - twigStart.z) * outwards.z;
	return pastStart < -radius * distanceVec3(stubTip, twigStart)
		|| distanceToSegment(point, twigStart, stubTip) >= perch.radius * twigReach + radius;
}

// The stretch of trunk from one radius below the body to one radius above it, so lean and bend are included.
function trunkBlocks(tree: TreeInstance, form: TreeForm, centre: Vec3, radius: number): boolean {
	const height = centre.y - tree.y;
	trunkCentreAt(tree, form, height - radius, worldStart);
	trunkCentreAt(tree, form, height + radius, worldEnd);
	return distanceToSegment(centre, worldStart, worldEnd) < barkRadius(tree, form, height - radius) + radius;
}

interface BranchRing {
	point: Vec3;
	radius: number;
}

// Each branch as it is drawn, in its form's unit space: the centre and radius of each ring, and a sphere around them all.
interface BranchShape {
	rings: readonly BranchRing[];
	middle: Vec3;
	reach: number;
}

const branchShapes: readonly (readonly BranchShape[])[] = treeForms.map((form) => form.branches.map((branch) => {
	const rings = Array.from({ length: branchRings + 1 }, (_, ring) => ({
		point: branchPoint(form, branch, ring / branchRings, vec3()),
		radius: branchRadiusAt(form, branch, ring / branchRings),
	}));
	const middle = vec3();
	for (const { point } of rings)
		setVec3(middle, middle.x + point.x / rings.length, middle.y + point.y / rings.length, middle.z + point.z / rings.length);
	const outerEdge = ({ point, radius }: BranchRing) => Math.hypot(point.x - middle.x, point.y - middle.y, point.z - middle.z) + radius;
	const reach = Math.max(...rings.map(outerEdge));
	return { rings, middle, reach };
}));

function branchShapesOf(tree: TreeInstance): readonly BranchShape[] {
	const shapes = branchShapes[tree.form];
	if (!shapes)
		throw new Error(`Tree form ${tree.form} does not exist.`);

	return shapes;
}

// Whether a sphere keeps clear of the tubes a tree's branches are drawn as, apart from the branch at index `except`. A
// tree's girth scales it across but not up, so a slim tree's branches are thicker up and down than across, and the
// thicker of the two counts.
export function clearOfBranches(tree: TreeInstance, centre: Vec3, radius: number, except?: number): boolean {
	const thickness = tree.height * Math.max(1, tree.girth);
	const shapes = branchShapesOf(tree);
	for (let index = 0; index < shapes.length; index++) {
		const shape = shapes[index];
		if (!shape || index === except)
			continue;

		treeLocalToWorld(tree, shape.middle, worldEnd);
		const far = shape.reach * thickness + radius;
		if (Math.hypot(centre.x - worldEnd.x, centre.y - worldEnd.y, centre.z - worldEnd.z) > far)
			continue;

		let previous: BranchRing | undefined;
		for (const ring of shape.rings) {
			treeLocalToWorld(tree, ring.point, worldEnd);
			if (previous && distanceToSegment(centre, worldStart, worldEnd) < Math.max(ring.radius, previous.radius) * thickness + radius)
				return false;

			copyVec3(worldStart, worldEnd);
			previous = ring;
		}
	}
	return true;
}

// A spot up a tree: the tree it is on, whether it clings to or hangs from the trunk, and the living branch it sits on, if any.
export type TreeSeat = Pick<DiscoveryAnchor, "kind" | "tree" | "limb">;

// Whether a body up a tree keeps clear of the trunks and branches of the trees around it. On its own tree it may touch
// the trunk it clings to or hangs from, or the branch it sits on, and nothing else.
export function clearInTrees(chunk: Pick<ForestChunk, "trees">, centre: Vec3, radius: number, seat: TreeSeat): boolean {
	for (const tree of chunk.trees) {
		if (Math.hypot(centre.x - tree.x, centre.z - tree.z) > tree.height * treeReach + radius)
			continue;

		const own = tree === seat.tree;
		const clinging = own && (seat.kind === AnchorKind.TrunkHigh || seat.kind === AnchorKind.Web);
		if (!clinging && trunkBlocks(tree, treeFormOf(tree), centre, radius))
			return false;
		if (!clearOfBranches(tree, centre, radius, own ? seat.limb : undefined))
			return false;
	}
	return true;
}
