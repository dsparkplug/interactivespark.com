import { type Object3D, Quaternion, Vector3 } from "three/webgpu";
import { ModelAxis } from "../../types/Assets";
import { findBone } from "./bones";

// Lag delays a bone behind the motion's base phase, in radians, so a chain such as a tail moves as a wave. Drift is
// the size of a slower second wave, as a share of the amplitude, that stops the motion visibly repeating. A gait sets
// it to 0 so the legs keep in step.
export interface BoneMotion {
	bone: string;
	axis: ModelAxis;
	amplitude: number;
	speed: number;
	lag?: number;
	drift?: number;
}

interface AxisMotion {
	motion: BoneMotion;
	axis: Vector3;
}

interface AnimatedBone {
	bone: Object3D;
	motions: AxisMotion[];
}

const modelAxes: Record<ModelAxis, Vector3> = {
	[ModelAxis.Forward]: new Vector3(1, 0, 0),
	[ModelAxis.Up]: new Vector3(0, 1, 0),
	[ModelAxis.Side]: new Vector3(0, 0, 1),
};

const turn = new Quaternion();
const defaultDrift = 0.5;

// Two sines at unrelated rates, so the motion drifts rather than visibly repeating.
export function idleAngle(motion: Readonly<BoneMotion>, time: number, phase: number): number {
	return Math.sin(time * motion.speed + phase) * motion.amplitude
		+ Math.sin(time * motion.speed * 0.37 + phase * 2) * motion.amplitude * (motion.drift ?? defaultDrift);
}

// Rocks named bones of a skinned model about axes of the upright model, for animals whose GLB has a skeleton but no
// animation clips. Each axis is converted once into its bone's parent space, where the rotation is added to the
// bone's pose, so a bone follows its animated parent. The owner restores the rest pose first (see RestPose).
export class BoneIdle {
	private readonly _bones: AnimatedBone[] = [];
	private readonly _phase: number;

	constructor(root: Object3D, upright: Object3D, motions: readonly BoneMotion[], phase: number) {
		this._phase = phase;
		upright.updateWorldMatrix(true, true);
		const uprightRotation = upright.getWorldQuaternion(new Quaternion());
		for (const motion of motions) {
			const bone = findBone(root, motion.bone);
			if (!bone?.parent)
				continue;

			const parentRotation = bone.parent.getWorldQuaternion(new Quaternion()).invert();
			const axis = modelAxes[motion.axis].clone().applyQuaternion(uprightRotation).applyQuaternion(parentRotation).normalize();
			this.animatedBone(bone).motions.push({ motion, axis });
		}
	}

	get bones(): Object3D[] {
		return this._bones.map(({ bone }) => bone);
	}

	update(time: number): void {
		for (const { bone, motions } of this._bones) {
			for (const { motion, axis } of motions) {
				turn.setFromAxisAngle(axis, idleAngle(motion, time, this._phase - (motion.lag ?? 0)));
				bone.quaternion.premultiply(turn);
			}
		}
	}

	private animatedBone(bone: Object3D): AnimatedBone {
		let animated = this._bones.find((entry) => entry.bone === bone);
		if (!animated) {
			animated = { bone, motions: [] };
			this._bones.push(animated);
		}
		return animated;
	}
}
