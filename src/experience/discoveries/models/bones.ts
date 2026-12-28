import { type AnimationClip, Bone, type Object3D, Vector3 } from "three/webgpu";
import { SetupWarning } from "../../../types/SetupWarning";

// A bone renamed in a model would silently lose its glow, idle motion or eyes, so development says so.
export function findBone(root: Object3D, name: string): Object3D | undefined {
	const bone = root.getObjectByName(name);
	if (!bone && import.meta.env.DEV)
		console.warn(`${SetupWarning.MissingBone} ${name}.`);
	return bone;
}

// A renamed clip would leave the model standing frozen, so development says so, as for a bone.
export function findClip(clips: readonly AnimationClip[], name: string): AnimationClip | undefined {
	const clip = clips.find((candidate) => candidate.name === name);
	if (!clip && import.meta.env.DEV)
		console.warn(`The model has no animation clip named ${name}.`);
	return clip;
}

// Hangs a part from a bone, so it follows the bone as the model moves. The offset is in metres along the upright
// model's axes from the bone, in the pose the model was built in. The part keeps the rotation and size it has in the
// upright model's space.
export function hangFromBone(part: Object3D, bone: Object3D, upright: Object3D, offset: readonly [number, number, number]): void {
	upright.updateWorldMatrix(true, true);
	part.position.copy(upright.worldToLocal(bone.getWorldPosition(new Vector3()))).add(new Vector3(...offset));
	upright.add(part);
	bone.attach(part);
}

// The way a bone points in the world: towards its first child bone, or on from its parent for the last in a chain.
export function boneDirection(bone: Object3D): Vector3 {
	const start = bone.getWorldPosition(new Vector3());
	const child = bone.children.find((candidate) => candidate instanceof Bone);
	if (child)
		return child.getWorldPosition(new Vector3()).sub(start).normalize();

	return start.sub(bone.parent?.getWorldPosition(new Vector3()) ?? start).normalize();
}
