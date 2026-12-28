import { type AnimationClip, AnimationMixer, type Object3D, Quaternion, Vector3 } from "three/webgpu";
import { findBone } from "./bones";

// The bones of a humanoid rig as Tripo exports it, with Mixamo's names less the colon.
export const humanBone = {
	hips: "mixamorigHips",
	chest: "mixamorigSpine2",
	head: "mixamorigHead",
	leftArm: "mixamorigLeftArm",
	rightArm: "mixamorigRightArm",
	leftForeArm: "mixamorigLeftForeArm",
	rightForeArm: "mixamorigRightForeArm",
	rightHand: "mixamorigRightHand",
	leftThigh: "mixamorigLeftUpLeg",
	rightThigh: "mixamorigRightUpLeg",
	leftShin: "mixamorigLeftLeg",
	rightShin: "mixamorigRightLeg",
} as const;

// A clip that carries the figure less far than this a loop runs on the spot, and plays at its own pace.
const onTheSpot = 0.3;
const up = new Vector3(0, 1, 0);
const facing = new Vector3();

export interface RunClip {
	clip: AnimationClip;
	// Metres one loop of the clip carried the figure forward, or 0 for a clip made on the spot.
	loopDistance: number;
}

// A clip of the figure running, with its travel across the ground and any turn of its hips taken out, since the scene
// moves and steers the figure along its route itself. How far one loop carried it is measured on the fitted model
// first, so the clip can be played at the pace the figure covers the ground and its feet do not slide.
export function runInPlace(source: AnimationClip, figure: Object3D): RunClip {
	const hips = findBone(figure, humanBone.hips);
	const mixer = new AnimationMixer(figure);
	mixer.clipAction(source).play();
	const start = new Vector3();
	const end = new Vector3();
	mixer.setTime(0);
	hips?.getWorldPosition(start);
	mixer.setTime(source.duration * 0.999);
	hips?.getWorldPosition(end);
	mixer.stopAllAction();
	mixer.uncacheRoot(figure);
	const travel = Math.hypot(end.x - start.x, end.z - start.z);

	const clip = source.clone();
	const track = clip.tracks.find((candidate) => candidate.name === `${humanBone.hips}.position`);
	if (track) {
		const { values } = track;
		for (let index = 3; index < values.length; index += 3) {
			values[index] = values[0] ?? 0;
			values[index + 2] = values[2] ?? 0;
		}
	}
	const turn = clip.tracks.find((candidate) => candidate.name === `${humanBone.hips}.quaternion`);
	if (turn)
		holdHeading(turn.values);
	return { clip, loopDistance: travel < onTheSpot ? 0 : travel };
}

// A clip made from a prompt can turn the figure round as it goes, so it would run backwards along its route. Each key
// of the hips is turned about the vertical back to the heading of the first.
function holdHeading(values: Float32Array): void {
	const key = new Quaternion().fromArray(values, 0);
	const start = heading(key);
	const turn = new Quaternion();
	for (let index = 4; index < values.length; index += 4) {
		key.fromArray(values, index);
		turn.setFromAxisAngle(up, start - heading(key));
		key.premultiply(turn).toArray(values, index);
	}
}

function heading(rotation: Quaternion): number {
	const forward = facing.set(0, 0, 1).applyQuaternion(rotation);
	return Math.atan2(forward.x, forward.z);
}
