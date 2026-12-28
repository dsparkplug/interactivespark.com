import type { Object3D, Quaternion } from "three/webgpu";

interface RestBone {
	bone: Object3D;
	rest: Quaternion;
}

// The rest rotations of the bones that code moves. Putting them back once at the start of each frame lets every layer
// that moves a bone, a clip, an idle and a threat display, add to the rest pose rather than to the last frame's,
// without each keeping its own copy. The layers still run in a fixed order, because a later one may read the pose.
export class RestPose {
	private readonly _bones: RestBone[] = [];

	constructor(bones: Iterable<Object3D>) {
		for (const bone of bones) {
			if (this._bones.some((entry) => entry.bone === bone))
				continue;

			this._bones.push({ bone, rest: bone.quaternion.clone() });
		}
	}

	restore(): void {
		for (const { bone, rest } of this._bones)
			bone.quaternion.copy(rest);
	}
}
