import type { ExperienceConfig } from "../config/schema";
import { addScaledVec3, copyVec3, normaliseVec3, type Vec3, vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk, RootInstance, TreeInstance } from "../types/ForestChunk";
import { barkRadius, clearOfBranches, standsClear, trunkCentreAt } from "./clearance";
import type { GroundSurface } from "./GroundSurface";
import type { SeededRandom } from "./seededRandom";
import { perchSeat, rootNominalRadius, stubCentre, stubRadius, stubTop } from "./stubShape";
import { type TrailCurve, type TrailLocation, type TrailSample, windingReach } from "./TrailCurve";
import { type BranchForm, branchPoint, branchRadiusAt, type TreeForm, treeFormOf, treeLocalToWorld, treeSink } from "./treeForms";
import { findWebSite } from "./webSite";
import { facingTowards, yawAlong } from "./yawAlong";

type DiscoverySettings = ExperienceConfig["discoveries"];

interface TreeSetting {
	tree: TreeInstance;
	form: TreeForm;
	dirX: number;
	dirZ: number;
	// From the tree towards where a visitor coming along the trail sees it from.
	sightX: number;
	sightZ: number;
	facing: number;
	fromTrail: number;
}

// A spot at the foot of a tree is no further along the trail than this from the tree itself.
export const baseLocateWindow = 3;
const branchAnchorFraction = 0.55;
// A small share of a branch's length either side of a point on it, across which its direction is measured.
const tangentStep = 0.01;
const perchLengthMin = 1;
const perchLengthMax = 1.6;
const perchRadiusMin = 0.05;
const perchRadiusMax = 0.08;
const perchPitchMax = 0.45;
// Stubs are turned square to the view from this far back along the trail, give or take the jitter in radians, and keep
// their tips this far from it.
export const perchSightBack = 8;
export const perchTurnJitter = 0.25;
export const perchTrailClearance = 1.2;
const perchSeatLimit = 0.85;
// How many lengths a stub is split into where it is checked against its tree's branches.
const stubChecks = 16;
const baseTurns = [0, 0.9, -0.9, 1.5, -1.5];

// Partway along the lowest branch, unless that branch is too high for the light to reach.
function branchAnchor(setting: TreeSetting, settings: DiscoverySettings, anchors: DiscoveryAnchor[]): boolean {
	const { tree, form, facing, fromTrail } = setting;
	const limb = form.branches.reduce(
		(lowest, candidate, index) => (candidate.height < (form.branches[lowest]?.height ?? Infinity) ? index : lowest),
		0,
	);
	const branch = form.branches[limb];
	if (!branch)
		return false;

	const seat = treeLocalToWorld(tree, branchTop(form, branch, branchAnchorFraction), vec3());
	if (seat.y - tree.y - treeSink > settings.branchAnchorMaxHeight)
		return false;

	const behind = treeLocalToWorld(tree, branchPoint(form, branch, branchAnchorFraction - tangentStep, vec3()), vec3());
	const ahead = treeLocalToWorld(tree, branchPoint(form, branch, branchAnchorFraction + tangentStep, vec3()), vec3());
	const pitch = Math.atan2(ahead.y - behind.y, Math.hypot(ahead.x - behind.x, ahead.z - behind.z));
	anchors.push({
		kind: AnchorKind.Branch,
		x: seat.x,
		y: seat.y,
		z: seat.z,
		facing,
		along: tree.along,
		fromTrail,
		branch: { yaw: facingTowards(behind.x, behind.z, ahead.x, ahead.z), pitch },
		tree,
		limb,
	});
	return true;
}

// The top of a branch's wood at a share of its length, in the tree's unit space: its curved centreline, raised by its
// radius square to the curve. The trunk geometry draws the branch as a tube round the same curve.
function branchTop(form: TreeForm, branch: BranchForm, t: number): Vec3 {
	const behind = branchPoint(form, branch, t - tangentStep, vec3());
	const ahead = branchPoint(form, branch, t + tangentStep, vec3());
	const along = normaliseVec3(vec3(ahead.x - behind.x, ahead.y - behind.y, ahead.z - behind.z));
	const up = normaliseVec3(addScaledVec3(vec3(0, 1, 0), along, -along.y));
	return addScaledVec3(branchPoint(form, branch, t, vec3()), up, branchRadiusAt(form, branch, t));
}

function pointAlong(out: Vec3, start: Vec3, direction: Vec3, distance: number): Vec3 {
	return addScaledVec3(copyVec3(out, start), direction, distance);
}

const stubShape = vec3();
const stubPoint = vec3();

// Whether a stub keeps clear of its own tree's living branches, checked at points along its drawn centreline. The stub
// runs from `start` along its own axes: along it, up square to it, and to the side.
function stubClearOfBranches(
	tree: TreeInstance,
	start: Vec3,
	along: Vec3,
	up: Vec3,
	across: Vec3,
	length: number,
	radius: number,
): boolean {
	const width = radius / rootNominalRadius;
	for (let step = 0; step <= stubChecks; step++) {
		const t = step / stubChecks;
		stubCentre(t, stubShape);
		pointAlong(stubPoint, start, along, t * length);
		addScaledVec3(addScaledVec3(stubPoint, up, stubShape.y * width), across, stubShape.z * width);
		if (!clearOfBranches(tree, stubPoint, stubRadius(t) * width))
			return false;
	}
	return true;
}

// A dead stub on the trunk, no higher than the highest branch spot and clear of the tree's living branches, gives
// birds and possums somewhere to sit where the living branches are too high to be lit. It points square to the view of
// a visitor coming along the trail, so they see it side-on rather than end-on and hidden behind whatever sits on it, and
// a web hung under it faces them. The seat is far enough out that the animal clears the bark. A tree with several stubs
// gives each its own band of the height range and turns them to alternate sides, so an animal on one never touches
// another.
function placePerch(
	random: SeededRandom,
	trail: TrailCurve,
	setting: TreeSetting,
	settings: DiscoverySettings,
	chunk: ForestChunk,
	side: number,
	band: number,
): void {
	const { tree, form, sightX, sightZ, facing, fromTrail } = setting;
	const preferredLength = random.range(perchLengthMin, perchLengthMax);
	const radius = random.range(perchRadiusMin, perchRadiusMax);
	const pitch = random.range(0, perchPitchMax);
	const heading = Math.atan2(sightZ, sightX) + side * (Math.PI / 2 + random.range(-perchTurnJitter, perchTurnJitter));
	const lowest = Math.min(settings.trunkAnchorHeight, settings.branchAnchorMaxHeight);
	const bandHeight = (settings.branchAnchorMaxHeight - lowest) / settings.perchesPerTree;
	const seatHeight = lowest + bandHeight * (band + random.next());
	const tint = random.next();

	const direction = vec3(Math.cos(heading) * Math.cos(pitch), Math.sin(pitch), Math.sin(heading) * Math.cos(pitch));
	const clearOfBark = (barkRadius(tree, form, seatHeight + treeSink) + settings.bodyClearance) / Math.cos(pitch);
	const seatDistance = Math.max(preferredLength * perchSeat, clearOfBark);
	const length = Math.max(preferredLength, seatDistance / perchSeatLimit);
	// The top of the drawn stub at the seat, turned from the stub's own axes (along, up square to it, and to the side).
	const top = stubTop(seatDistance / length, radius, vec3());
	const up = vec3(-Math.sin(pitch) * Math.cos(heading), Math.cos(pitch), -Math.sin(pitch) * Math.sin(heading));
	const across = vec3(-Math.sin(heading), 0, Math.cos(heading));
	const lift = addScaledVec3(addScaledVec3(vec3(), up, top.y), across, top.z);
	const baseHeight = Math.max(0, seatHeight + treeSink - direction.y * seatDistance - lift.y);
	const start = trunkCentreAt(tree, form, baseHeight, vec3());
	const seat = addScaledVec3(pointAlong(vec3(), start, direction, seatDistance), lift, 1);
	const tip = pointAlong(vec3(), start, direction, length);
	if (seat.y - tree.y - treeSink > settings.branchAnchorMaxHeight
			|| trail.distanceTo(tip.x, tip.z, tree.along - windingReach, tree.along + windingReach) < perchTrailClearance
			|| !stubClearOfBranches(tree, start, direction, up, across, length, radius))
		return;

	const centre = pointAlong(vec3(), start, direction, length / 2);
	const yaw = yawAlong(direction.x, direction.z);
	const perch: RootInstance = { x: centre.x, y: centre.y, z: centre.z, yaw, pitch, length, radius, tint };
	chunk.perches.push(perch);
	chunk.anchors.push({
		kind: AnchorKind.Branch,
		x: seat.x,
		y: seat.y,
		z: seat.z,
		facing,
		along: tree.along,
		fromTrail,
		branch: { yaw, pitch },
		tree,
		perch,
	});
}

// At the foot of the tree on the trail side, or turned a little to either side when a stub or rock is in the way. It
// stands on the ground there, not at the tree's height, because the tree is sunk below the ground.
function placeBaseAnchor(
	setting: TreeSetting,
	ground: GroundSurface,
	settings: DiscoverySettings,
	chunk: ForestChunk,
	location: TrailLocation,
): void {
	const { tree, form, dirX, dirZ, facing, fromTrail } = setting;
	const distance = barkRadius(tree, form, 0) + settings.bodyClearance;
	for (const turn of baseTurns) {
		const x = tree.x + (dirX * Math.cos(turn) - dirZ * Math.sin(turn)) * distance;
		const z = tree.z + (dirX * Math.sin(turn) + dirZ * Math.cos(turn)) * distance;
		if (!standsClear(chunk, x, z, settings.bodyClearance, tree))
			continue;

		const y = ground.groundHeightAt(x, z, tree.along - baseLocateWindow, tree.along + baseLocateWindow, location);
		chunk.anchors.push({
			kind: AnchorKind.TreeBase,
			x,
			y,
			z,
			facing,
			along: tree.along,
			fromTrail: fromTrail - distance * Math.cos(turn),
			tree,
		});
		return;
	}
}

function towardsSight(trail: TrailCurve, tree: TreeInstance, sample: TrailSample): { x: number; z: number } {
	trail.sample(tree.along - perchSightBack, sample);
	return { x: sample.x - tree.x, z: sample.z - tree.z };
}

// Base spots wait until every stub exists, so something at the foot of one tree never stands under another's.
export function placeTreeAnchors(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	settings: DiscoverySettings,
	sample: TrailSample,
): void {
	const trail = ground.trail;
	const bases: TreeSetting[] = [];
	for (const tree of chunk.trees) {
		const form = treeFormOf(tree);
		trail.sample(tree.along, sample);
		const towardX = sample.x - tree.x;
		const towardZ = sample.z - tree.z;
		const length = Math.hypot(towardX, towardZ) || 1;
		const dirX = towardX / length;
		const dirZ = towardZ / length;
		const facing = facingTowards(tree.x, tree.z, sample.x, sample.z);
		const { x: sightX, z: sightZ } = towardsSight(trail, tree, sample);
		const setting: TreeSetting = { tree, form, dirX, dirZ, sightX, sightZ, facing, fromTrail: length };
		bases.push(setting);

		const trunkHeight = settings.trunkAnchorHeight + treeSink;
		const trunk = trunkCentreAt(tree, form, trunkHeight, vec3());
		const out = barkRadius(tree, form, trunkHeight);
		chunk.anchors.push({
			kind: AnchorKind.TrunkHigh,
			x: trunk.x + dirX * out,
			y: trunk.y,
			z: trunk.z + dirZ * out,
			facing,
			along: tree.along,
			fromTrail: length - out,
			tree,
		});

		if (branchAnchor(setting, settings, chunk.anchors))
			continue;

		const firstSide = random.chance(0.5) ? 1 : -1;
		for (let band = 0; band < settings.perchesPerTree; band++) {
			if (random.chance(settings.perchShare))
				placePerch(random, trail, setting, settings, chunk, band % 2 === 0 ? firstSide : -firstSide, band);
		}
	}

	const location: TrailLocation = { along: 0, lateral: 0 };
	for (const setting of bases)
		placeBaseAnchor(setting, ground, settings, chunk, location);
}

// How much of the way from a web's hub to its outermost end each point checked against the trail lies.
const webTrailChecks = [0, 0.5, 1];

// A web hangs below a dead stub wherever there is room for one, clear of the trail. Whether the trees, rocks and stubs
// around it leave room is checked when it is chosen, when every chunk near it is known.
export function placeWebs(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	settings: DiscoverySettings["web"],
	sample: TrailSample,
): void {
	const webs: DiscoveryAnchor[] = [];
	for (const { perch, tree } of chunk.anchors) {
		if (!perch || !tree)
			continue;

		const web = findWebSite(random, perch, tree, tree.y + treeSink, towardsSight(ground.trail, tree, sample), settings);
		if (!web)
			continue;

		const { hub, ends: [tip], facing } = web;
		const fromTrail = (share: number): number => ground.trail.distanceTo(
			hub.x + (tip.x - hub.x) * share,
			hub.z + (tip.z - hub.z) * share,
			tree.along - windingReach,
			tree.along + windingReach,
		);
		if (webTrailChecks.some((share) => fromTrail(share) < settings.trailClearance))
			continue;

		webs.push({ kind: AnchorKind.Web, x: hub.x, y: hub.y, z: hub.z, facing, along: tree.along, fromTrail: fromTrail(0), tree, web });
	}
	chunk.anchors.push(...webs);
}
