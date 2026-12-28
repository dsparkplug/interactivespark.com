import { clamp } from "../shared/math";
import { setVec3, type Vec3 } from "../shared/vec3";
import type { TreeInstance } from "../types/ForestChunk";

export interface BranchForm {
	height: number;
	azimuth: number;
	length: number;
	rise: number;
	// Its radius where it leaves the trunk, as a share of the trunk's radius there.
	thickness?: number;
}

// A trunk shape in unit space: height 1, centreline bending quadratically, with a few branches. The geometry builder
// and canopy placement both read these, so leaves always sit on branch tips.
export interface TreeForm {
	radiusRatio: number;
	bendX: number;
	bendZ: number;
	branches: BranchForm[];
}

// How far a tree's base is sunk below the ground, in metres.
export const treeSink = 0.15;

// How far below its top edge a canopy card hangs from its branch, as a share of the card's height. The leaf
// textures grow their twigs from this point.
export const canopyHang = 0.1;

export const treeForms: readonly TreeForm[] = [
	{
		radiusRatio: 0.017,
		bendX: 0.05,
		bendZ: -0.02,
		branches: [
			{ height: 0.2, azimuth: 3.4, length: 0.17, rise: 0.25, thickness: 0.28 },
			{ height: 0.54, azimuth: 5.3, length: 0.12, rise: 0.6 },
			{ height: 0.62, azimuth: 0.4, length: 0.16, rise: 0.75 },
			{ height: 0.68, azimuth: 1.6, length: 0.13, rise: 0.8 },
			{ height: 0.74, azimuth: 2.6, length: 0.13, rise: 0.85 },
			{ height: 0.8, azimuth: 3.7, length: 0.1, rise: 0.9 },
			{ height: 0.86, azimuth: 4.4, length: 0.1, rise: 0.95 },
			{ height: 0.92, azimuth: 0.9, length: 0.07, rise: 1.05 },
		],
	},
	{
		radiusRatio: 0.021,
		bendX: -0.08,
		bendZ: 0.04,
		branches: [
			{ height: 0.18, azimuth: 5.2, length: 0.17, rise: 0.22, thickness: 0.26 },
			{ height: 0.55, azimuth: 1.2, length: 0.2, rise: 0.55 },
			{ height: 0.62, azimuth: 4.7, length: 0.15, rise: 0.6 },
			{ height: 0.7, azimuth: 3.9, length: 0.17, rise: 0.7 },
			{ height: 0.75, azimuth: 0.3, length: 0.13, rise: 0.8 },
			{ height: 0.8, azimuth: 5.6, length: 0.12, rise: 0.9 },
			{ height: 0.85, azimuth: 3.1, length: 0.09, rise: 0.95 },
			{ height: 0.9, azimuth: 2.2, length: 0.08, rise: 1.0 },
		],
	},
	{
		radiusRatio: 0.014,
		bendX: 0.02,
		bendZ: 0.07,
		branches: [
			{ height: 0.36, azimuth: 2.3, length: 0.08, rise: 0.4 },
			{ height: 0.6, azimuth: 0.5, length: 0.1, rise: 0.65 },
			{ height: 0.7, azimuth: 5.0, length: 0.12, rise: 0.9 },
			{ height: 0.76, azimuth: 3.3, length: 0.1, rise: 0.85 },
			{ height: 0.82, azimuth: 1.9, length: 0.1, rise: 1.0 },
			{ height: 0.9, azimuth: 4.2, length: 0.07, rise: 1.05 },
		],
	},
];

// A form index outside the list is a generator bug, so it throws rather than leaving a tree without collision, canopy
// or anchors.
export function treeFormOf(tree: Pick<TreeInstance, "form">): TreeForm {
	const form = treeForms[tree.form];
	if (!form)
		throw new Error(`Tree form ${tree.form} does not exist.`);

	return form;
}

export function trunkPoint(form: TreeForm, t: number, out: Vec3): Vec3 {
	return setVec3(out, form.bendX * t * t, t, form.bendZ * t * t);
}

// ScribblePattern works out the same shape in its shader.
export const trunkFlare = 0.7;
export const trunkFlareFall = 18;
export const trunkTaper = 0.72;

// The trunk's radius in unit space at a height from 0 to 1: flared at the ground and tapering towards the top.
export function trunkRadius(form: TreeForm, t: number): number {
	const flare = 1 + trunkFlare * Math.exp(-t * trunkFlareFall);
	const taper = 1 - trunkTaper * t;
	return form.radiusRatio * flare * taper;
}

// The trunk is drawn with this many rings up its height and sides around it, and each branch with this many rings.
export const trunkRings = 18;
export const trunkSides = 10;
export const branchRings = 10;
// A trunk's flat sides make it a little less far around than the circle its corners are on.
export const trunkFlatSides = (trunkSides / Math.PI) * Math.sin(Math.PI / trunkSides);

// The drawn trunk's radius in unit space, which runs straight from one ring to the next. Near the ground that is wider
// than the flare's curve, by a centimetre or two on a tall tree.
export function drawnTrunkRadius(form: TreeForm, t: number): number {
	const position = clamp(t, 0, 1) * trunkRings;
	const ring = Math.min(Math.floor(position), trunkRings - 1);
	const below = trunkRadius(form, ring / trunkRings);
	return below + (trunkRadius(form, (ring + 1) / trunkRings) - below) * (position - ring);
}

const defaultBranchThickness = 0.45;

// A branch's radius in unit space where it leaves the trunk. It tapers towards the tip.
export function branchRadius(form: TreeForm, branch: BranchForm): number {
	return trunkRadius(form, branch.height) * (branch.thickness ?? defaultBranchThickness);
}

export function branchTip(form: TreeForm, branch: BranchForm, out: Vec3): Vec3 {
	trunkPoint(form, branch.height, out);
	const horizontal = Math.cos(branch.rise) * branch.length;
	out.x += Math.cos(branch.azimuth) * horizontal;
	out.y += Math.sin(branch.rise) * branch.length;
	out.z += Math.sin(branch.azimuth) * horizontal;
	return out;
}

// A point's share of its tree's sway, which the trunk geometry stores as its uv v coordinate: the height a branch
// leaves the trunk at, rising along it to its tip.
export function branchSwayHeight(branch: BranchForm, t: number): number {
	return branch.height + (Math.min(1, branch.height + branch.length) - branch.height) * t;
}

const branchCurveStart = { x: 0, y: 0, z: 0 };
const branchCurveTip = { x: 0, y: 0, z: 0 };

// How far a branch bows upwards, and wanders sideways and up and down, from the straight line between its ends, as a
// share of its length.
const bow = 0.08;
const crookSide = 0.05;
const crookUp = 0.03;

// A fixed number from 0 to 2π for each branch, so every branch bends in its own way and the same way every time.
function crookPhase(branch: BranchForm): number {
	const hashed = Math.sin(branch.azimuth * 12.9898 + branch.height * 78.233) * 43758.5453;
	return (hashed - Math.floor(hashed)) * Math.PI * 2;
}

// A point on a branch's centreline from where it leaves the trunk (t = 0) to its tip (t = 1), bowing a little
// between and wandering from side to side and up and down, as a eucalypt's crooked limbs do. The ends stay put, so
// leaves still hang from the tip. The trunk geometry, canopy placement and branch seats all follow this curve.
export function branchPoint(form: TreeForm, branch: BranchForm, t: number, out: Vec3): Vec3 {
	trunkPoint(form, branch.height, branchCurveStart);
	branchTip(form, branch, branchCurveTip);
	const dx = branchCurveTip.x - branchCurveStart.x;
	const dz = branchCurveTip.z - branchCurveStart.z;
	const across = Math.hypot(dx, dz) || 1;
	const phase = crookPhase(branch);
	const envelope = Math.sin(t * Math.PI) * branch.length;
	const side = envelope * crookSide * Math.sin(t * Math.PI * 1.5 + phase);
	const lift = envelope * (bow + crookUp * Math.sin(t * Math.PI * 2 + phase * 1.7));
	return setVec3(
		out,
		branchCurveStart.x + dx * t - (dz / across) * side,
		branchCurveStart.y + (branchCurveTip.y - branchCurveStart.y) * t + lift,
		branchCurveStart.z + dz * t + (dx / across) * side,
	);
}

// A branch's radius at a point along it: tapering towards the tip, with gentle swellings, and closing to a point at the
// tip so the tube's open end never shows.
export function branchRadiusAt(form: TreeForm, branch: BranchForm, t: number): number {
	const knots = 1 + 0.08 * Math.sin(t * Math.PI * 3 + crookPhase(branch) * 2.3);
	const closing = Math.sqrt(Math.max(0, 1 - t ** 6));
	return branchRadius(form, branch) * (1 - 0.8 * t) * knots * closing;
}

// Applies a tree instance's transform to a unit-space point: scale, then rotate about Y, X and Z (Euler order ZXY,
// matching Matrix4.compose on the rendering side), then translate.
export function treeLocalToWorld(tree: TreeInstance, local: Vec3, out: Vec3): Vec3 {
	const scaledX = local.x * tree.height * tree.girth;
	const scaledY = local.y * tree.height;
	const scaledZ = local.z * tree.height * tree.girth;

	const cosY = Math.cos(tree.rotation);
	const sinY = Math.sin(tree.rotation);
	const turnedX = scaledX * cosY + scaledZ * sinY;
	const turnedZ = -scaledX * sinY + scaledZ * cosY;

	const cosX = Math.cos(tree.leanX);
	const sinX = Math.sin(tree.leanX);
	const leanedY = scaledY * cosX - turnedZ * sinX;
	const leanedZ = scaledY * sinX + turnedZ * cosX;

	const cosZ = Math.cos(tree.leanZ);
	const sinZ = Math.sin(tree.leanZ);
	const x = turnedX * cosZ - leanedY * sinZ;
	const y = turnedX * sinZ + leanedY * cosZ;

	return setVec3(out, x + tree.x, y + tree.y, leanedZ + tree.z);
}
