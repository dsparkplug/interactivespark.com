import { Bone, Group, Sprite, Vector3 } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { visualFrame } from "../../../test/visualFrame";
import { GlowSpriteMaterial } from "../../materials/GlowSpriteMaterial";
import { EyeShine, type EyeSpec } from "./EyeShine";

const spec: EyeSpec = { offset: [0.3, 0.4, 0], spacing: 0.06, colour: "#ffaa55" };
const scale = 1.4;
const camera = { x: 0, y: 1.6, z: 0 };

// A model five metres from the camera, turned by the given yaw, and mirrored across Z as the stage mirrors the sugar
// glider when the visitor stands on its +Z side.
function placedEyes(yaw: number, mirrored: boolean, at = new Vector3(5, 0, 2)): { anchor: Vector3; eyes: Vector3[] } {
	const owner = new Group();
	owner.position.copy(at);
	owner.rotation.set(0, yaw, 0);
	owner.scale.set(scale, scale, mirrored ? -scale : scale);
	const shine = new EyeShine(owner, owner, spec, 0);

	shine.update(visualFrame({ time: 1, motionTime: 1, eyeshine: 1, camera }));
	owner.updateMatrixWorld(true);

	const anchor = new Vector3(...spec.offset).applyMatrix4(owner.matrixWorld);
	const eyes: Vector3[] = [];
	owner.traverse((child) => {
		if (child instanceof Sprite)
			eyes.push(child.getWorldPosition(new Vector3()));
	});
	return { anchor, eyes };
}

// The opacity of a model's eyes after one frame at the given motion time and motion.
function eyeOpacity(blinkPhase: number, motionTime: number, motion: number, eyes = spec): number {
	const owner = new Group();
	const shine = new EyeShine(owner, owner, eyes, blinkPhase);
	shine.update(visualFrame({ time: motionTime, motionTime, eyeshine: 1, motion, camera }));
	const eye = owner.getObjectsByProperty("isSprite", true)[0];
	if (!(eye instanceof Sprite) || !(eye.material instanceof GlowSpriteMaterial))
		throw new Error("The model has no eyes.");

	return eye.material.glowOpacity.value;
}

// The width of one eye, drawn the given distance straight ahead of the camera.
function eyeWidth(eyes: EyeSpec, distance: number): number {
	const owner = new Group();
	owner.position.set(camera.x + distance, camera.y, camera.z);
	new EyeShine(owner, owner, { ...eyes, offset: [0, 0, 0] }, 0).update(visualFrame({ time: 1, motionTime: 1, eyeshine: 1, camera }));
	const eye = owner.getObjectsByProperty("isSprite", true)[0];
	if (!eye)
		throw new Error("The model has no eyes.");

	return eye.scale.x;
}

const horizontalDistance = (point: Vector3): number => Math.hypot(point.x - camera.x, point.z - camera.z);

describe("EyeShine", () => {
	it.each([1, 30])("draws smaller eyes by the same share, near or far (%f m away)", (distance) => {
		const usual = eyeWidth(spec, distance);

		expect(eyeWidth({ ...spec, size: 0.4 }, distance)).toBeCloseTo(usual * 0.4, 6);
	});

	it("never shuts the eyes of an animal that does not blink", () => {
		const { eyeBlinkLength } = defaultConfig.discoveries;
		const midBlink = eyeBlinkLength / 2;

		expect(eyeOpacity(0, midBlink, 1)).toBe(0);
		expect(eyeOpacity(0, midBlink, 1, { ...spec, blinks: false })).toBe(1);
	});

	it.each([0, 0.6, 1.2, 2, 3])("draws both eyes of a mirrored model nearer the viewer than its head at yaw %f", (yaw) => {
		const { anchor, eyes } = placedEyes(yaw, true);

		expect(eyes).toHaveLength(2);
		for (const eye of eyes)
			expect(horizontalDistance(eye)).toBeLessThan(horizontalDistance(anchor) - 0.15);
	});

	it("keeps the eyes over the head on screen for a bird on a perch above the viewer", () => {
		const { anchor, eyes } = placedEyes(0.6, false, new Vector3(2.5, 2.4, 1));
		const [left, right] = eyes;
		if (!left || !right)
			throw new Error("Expected two eyes.");
		const eye = new Vector3(camera.x, camera.y, camera.z);
		const towardsHead = anchor.clone().sub(eye).normalize();
		const towardsEyes = left.clone().add(right).multiplyScalar(0.5).sub(eye).normalize();

		expect(towardsEyes.angleTo(towardsHead)).toBeLessThan(0.002);
	});

	it("keeps the eyes their full spacing apart, across the line of sight, whether or not the model is mirrored", () => {
		for (const mirrored of [false, true]) {
			const { anchor, eyes } = placedEyes(1.2, mirrored);
			const [left, right] = eyes;
			if (!left || !right)
				throw new Error("The model has no eyes.");

			const between = new Vector3().subVectors(right, left);
			const sight = new Vector3(camera.x - anchor.x, 0, camera.z - anchor.z).normalize();
			expect(between.length()).toBeCloseTo(spec.spacing * scale, 5);
			expect(between.dot(sight)).toBeCloseTo(0, 5);
		}
	});

	it("spaces the eyes by the owner's world scale when the owner sits inside a scaled parent", () => {
		const parent = new Group();
		parent.scale.setScalar(2);
		const owner = new Group();
		owner.position.set(2, 0, 2);
		parent.add(owner);
		const shine = new EyeShine(owner, owner, spec, 0);

		shine.update(visualFrame({ time: 1, motionTime: 1, eyeshine: 1, camera }));

		parent.updateMatrixWorld(true);
		const [left, right] = owner.getObjectsByProperty("isSprite", true).map((eye) => eye.getWorldPosition(new Vector3()));
		expect(left?.distanceTo(right ?? new Vector3())).toBeCloseTo(spec.spacing * 2, 5);
	});

	it("hangs the eyes from the named bone, measuring the offset from it", () => {
		const owner = new Group();
		const head = new Bone();
		head.name = "head";
		head.position.set(0, 1, 0);
		owner.add(head);
		const shine = new EyeShine(owner, owner, { ...spec, bone: "head" }, 0);

		shine.update(visualFrame({ time: 1, motionTime: 1, eyeshine: 1, camera }));

		const eyes = owner.getObjectsByProperty("isSprite", true);
		expect(eyes.every((eye) => eye.visible && eye.parent?.visible)).toBe(true);
		expect(eyes.every((eye) => eye.position.y > 1.3)).toBe(true);
	});

	it("shows no eyes when the model lacks the named bone, rather than hanging them from its base", () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const owner = new Group();
		const shine = new EyeShine(owner, owner, { ...spec, bone: "head" }, 0);

		shine.update(visualFrame({ time: 1, motionTime: 1, eyeshine: 1, camera }));

		const eyes = owner.getObjectsByProperty("isSprite", true);
		expect(eyes.some((eye) => eye.parent?.visible)).toBe(false);
	});

	it("keeps the eyes open without motion, even when motion time stopped inside a blink", () => {
		const insideBlink = defaultConfig.discoveries.eyeBlinkLength / 2;

		expect(eyeOpacity(0, insideBlink, 1)).toBe(0);
		expect(eyeOpacity(0, insideBlink, 0)).toBe(1);
	});

	it("offsets the blink by its phase as a share of the blink period", () => {
		const { eyeBlinkPeriod, eyeBlinkLength } = defaultConfig.discoveries;
		const phase = 0.9;

		expect(eyeOpacity(phase, (1 - phase) * eyeBlinkPeriod + eyeBlinkLength / 2, 1)).toBe(0);
	});
});
