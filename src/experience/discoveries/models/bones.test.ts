import { AnimationClip, Bone, Group, Object3D, Vector3 } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { findBone, findClip, hangFromBone } from "./bones";

describe("findBone", () => {
	it("finds a bone by name without a warning", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const root = new Group();
		const head = new Bone();
		head.name = "Head";
		root.add(head);

		expect(findBone(root, "Head")).toBe(head);
		expect(warn).not.toHaveBeenCalled();
	});
});

describe("findClip", () => {
	const clips = [new AnimationClip("idle", 1, []), new AnimationClip("look_around", 2, [])];

	it("finds a clip by name without a warning", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		expect(findClip(clips, "look_around")).toBe(clips[1]);
		expect(warn).not.toHaveBeenCalled();
	});

	it("warns in development when the model has no clip of that name", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		expect(findClip(clips, "walk")).toBeUndefined();
		expect(warn).toHaveBeenCalledWith("The model has no animation clip named walk.");
	});
});

// A rig as a loaded model has one: an upright model turned to face +X, a root shrunk from centimetres, and a head
// bone turned and placed away from the base.
function rig(): { upright: Group; head: Bone } {
	const upright = new Group();
	const turned = new Group();
	turned.rotation.y = Math.PI / 2;
	const root = new Group();
	root.scale.setScalar(0.01);
	const neck = new Bone();
	neck.position.set(10, 40, -5);
	neck.rotation.set(0.3, -0.8, 0.5);
	const head = new Bone();
	head.position.set(0, 12, 3);
	head.rotation.set(-0.2, 0.4, 0.1);
	upright.add(turned);
	turned.add(root);
	root.add(neck);
	neck.add(head);
	return { upright, head };
}

function worldPosition(part: Object3D): Vector3 {
	part.updateWorldMatrix(true, false);
	return part.getWorldPosition(new Vector3());
}

describe("hangFromBone", () => {
	it("puts a part where an offset from the base did, once the offset is measured from the bone at rest", () => {
		const { upright, head } = rig();
		const fromBase = new Vector3(0.12, 0.47, 0.03);
		const before = new Object3D();
		before.position.copy(fromBase);
		upright.add(before);
		upright.updateWorldMatrix(true, true);
		head.attach(before);
		const rest = upright.worldToLocal(worldPosition(head));
		const after = new Object3D();

		hangFromBone(after, head, upright, fromBase.clone().sub(rest).toArray());
		const atRest = worldPosition(after).distanceTo(worldPosition(before));
		head.rotation.x += 0.6;
		head.updateWorldMatrix(true, true);

		expect(atRest).toBeLessThan(1e-9);
		expect(worldPosition(after).distanceTo(worldPosition(before))).toBeLessThan(1e-9);
	});

	it("measures the offset from the bone along the upright model's axes, keeping the part's size", () => {
		const { upright, head } = rig();
		const part = new Object3D();
		part.scale.setScalar(0.09);
		upright.updateWorldMatrix(true, true);
		const bone = upright.worldToLocal(worldPosition(head));

		hangFromBone(part, head, upright, [0, 0.085, 0.17]);

		expect(upright.worldToLocal(worldPosition(part)).sub(bone).distanceTo(new Vector3(0, 0.085, 0.17))).toBeLessThan(1e-9);
		expect(part.getWorldScale(new Vector3()).x).toBeCloseTo(0.09, 9);
	});
});
