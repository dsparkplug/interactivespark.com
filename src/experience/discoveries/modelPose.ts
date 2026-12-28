import { clampedTurn } from "../shared/math";
import type { Vec3 } from "../shared/vec3";
import { type ActiveDiscovery, type BranchDirection, ModelOrientation } from "../types/Discovery";

// Yaw turns the model about the vertical; tilt raises its head (+X) before the yaw is applied.
export interface ModelPose {
	yaw: number;
	tilt: number;
}

// A model leaning on a tree turns no further than this from facing the trail, so the trunk stays behind it rather
// than beside it, where it would swallow the model.
const treeTurnLimit = Math.PI / 4;

// A bird perched across its branch turns no further than this from square to it, or its hanging tail would pass
// through the wood.
const acrossTurnLimit = Math.PI / 12;

// Yaw turns local +Z to point along (sin yaw, cos yaw), so atan2 of the offset to the camera shows the outline's
// face to the camera. A profile may be turned half a circle to face left instead of right; a front view may not,
// because its eyes are on the front face only.
export function poseFor(orientation: ModelOrientation, active: Readonly<ActiveDiscovery>, camera: Vec3, out: ModelPose): ModelPose {
	out.tilt = 0;
	if (orientation === ModelOrientation.Branch && active.branch)
		return alongBranch(active.branch, active, camera, out);

	const towardsCamera = Math.atan2(camera.x - active.x, camera.z - active.z);
	if (orientation === ModelOrientation.Front || orientation === ModelOrientation.Branch)
		out.yaw = towardsCamera;
	else if (orientation === ModelOrientation.AcrossBranch)
		out.yaw = acrossBranch(active.branch, towardsCamera - Math.PI / 2);
	else if (orientation === ModelOrientation.AgainstTree)
		out.yaw = turnedTowards(awayFromTree(active.facing), towardsCamera, treeTurnLimit);
	else if (orientation === ModelOrientation.Profile)
		out.yaw = towardsCamera + (active.seed % 2 === 0 ? 0 : Math.PI);
	else
		out.yaw = active.facing;
	return out;
}

// The anchor's facing points local +X at the trail, so a quarter turn more points local +Z there instead.
function awayFromTree(facing: number): number {
	return facing + Math.PI / 2;
}

function turnedTowards(from: number, to: number, limit: number): number {
	return from + clampedTurn(to - from, limit);
}

// Points local +X out from the branch on the side nearer the camera, and as far towards the camera as the limit allows.
function acrossBranch(branch: BranchDirection | undefined, towardsCamera: number): number {
	if (!branch)
		return towardsCamera;

	const square = branch.yaw + Math.PI / 2;
	const nearer = Math.cos(towardsCamera - square) >= 0 ? square : square + Math.PI;
	return turnedTowards(nearer, towardsCamera, acrossTurnLimit);
}

// Whether the camera stands on the +Z side of a model turned to this yaw, where local +Z points along
// (sin yaw, cos yaw).
export function cameraOnPlusZ(yaw: number, active: Vec3, camera: Vec3): boolean {
	return Math.sin(yaw) * (camera.x - active.x) + Math.cos(yaw) * (camera.z - active.z) > 0;
}

// Faces whichever end of the branch is nearer the camera: head up the slope towards the tip, or down it towards the
// trunk.
function alongBranch(branch: BranchDirection, active: Vec3, camera: Vec3, out: ModelPose): ModelPose {
	const outwards = Math.cos(branch.yaw) * (camera.x - active.x) - Math.sin(branch.yaw) * (camera.z - active.z) >= 0;
	out.yaw = outwards ? branch.yaw : branch.yaw + Math.PI;
	out.tilt = outwards ? branch.pitch : -branch.pitch;
	return out;
}
