import { Bone, Group, Quaternion, Vector3 } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { ModelAxis } from "../../types/Assets";
import { BoneIdle, type BoneMotion, idleAngle } from "./BoneIdle";
import { RestPose } from "./RestPose";

// A neck bone whose parent is pitched forward, so the bone's local axes differ from the model's.
function skeleton(): { model: Group; neck: Bone } {
	const model = new Group();
	const chest = new Bone();
	chest.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 3);
	const neck = new Bone();
	neck.name = "Neck";
	neck.position.set(0, 0.2, 0);
	model.add(chest);
	chest.add(neck);
	model.updateMatrixWorld(true);
	return { model, neck };
}

// Poses the idle as its owner does each frame, from the rest pose.
function poser(idle: BoneIdle): (time: number) => void {
	const rest = new RestPose(idle.bones);
	return (time) => {
		rest.restore();
		idle.update(time);
	};
}

function worldRotation(bone: Bone): Quaternion {
	bone.updateWorldMatrix(true, false);
	return bone.getWorldQuaternion(new Quaternion());
}

describe("BoneIdle", () => {
	const turnHead: BoneMotion = { bone: "Neck", axis: ModelAxis.Up, amplitude: 0.3, speed: 1 };

	it("turns a bone about the model's vertical axis whatever its parent's orientation", () => {
		const { model, neck } = skeleton();
		const rest = worldRotation(neck);
		const pose = poser(new BoneIdle(model, model, [turnHead], 0));

		pose(1.2);

		const expected = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), idleAngle(turnHead, 1.2, 0)).multiply(rest);
		expect(worldRotation(neck).angleTo(expected)).toBeLessThan(1e-6);
	});

	it("repeats a motion without drift exactly once a cycle", () => {
		const step: BoneMotion = { ...turnHead, drift: 0 };
		const cycle = Math.PI * 2 / step.speed;

		const angles = [0.4, 0.4 + cycle, 0.4 + cycle * 3].map((time) => idleAngle(step, time, 1));

		expect(angles[1]).toBeCloseTo(angles[0] ?? 0, 9);
		expect(angles[2]).toBeCloseTo(angles[0] ?? 0, 9);
	});

	it("does not accumulate its offsets when the rest pose is restored before each update", () => {
		const { model, neck } = skeleton();
		const pose = poser(new BoneIdle(model, model, [turnHead], 0));
		pose(1.2);
		const first = neck.quaternion.clone();

		pose(1.2);

		expect(neck.quaternion.angleTo(first)).toBeLessThan(1e-9);
	});

	it("ignores motions for bones the model does not have, and says which", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const { model, neck } = skeleton();
		const rest = neck.quaternion.clone();
		const pose = poser(new BoneIdle(model, model, [{ ...turnHead, bone: "Tail" }], 0));

		pose(1.2);

		expect(neck.quaternion.angleTo(rest)).toBe(0);
		expect(warn).toHaveBeenCalledWith("The model has no bone named Tail.");
	});
});
