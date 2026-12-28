import { Bone, Group, Mesh, Object3D, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { discoveryLight } from "../../../test/discoveryLight";
import { frame } from "../../../test/frames";
import { visualFrame } from "../../../test/visualFrame";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { DiscoveryType } from "../../types/Discovery";
import type { VisualFrame } from "./DiscoveryVisual";
import { Tongue } from "./Tongue";

const settings = defaultConfig.discoveries;
// From the head bone, which is 0.3 m ahead of the base.
const mouth = [0.05, 0.02, 0] as const;

function snakeHead(): { tongue: Tongue; mesh: Object3D } {
	const model = new Group();
	const root = new Bone();
	const head = new Bone();
	head.name = "Head";
	head.position.x = 0.3;
	root.add(head);
	model.add(root);
	model.updateMatrixWorld(true);
	const tongue = new Tongue(
		root,
		model,
		"Head",
		{ mouth, length: 0.05, colour: "#000000" },
		discoveryLight(DiscoveryType.RedBellyBlackSnake),
		0.3,
	);
	return { tongue, mesh: model.getObjectsByProperty("isMesh", true)[0] ?? new Object3D() };
}

function visualAt(motionTime: number, motion = 1): VisualFrame {
	return visualFrame({ time: motionTime, motionTime, motion, roused: 1 });
}

describe("Tongue", () => {
	it("stays in until the animal is roused past tongueFrom", () => {
		const { tongue, mesh } = snakeHead();
		const shown: boolean[] = [];

		for (let time = 0; time < 5; time += frame) {
			tongue.update(visualAt(time), settings.tongueFrom * 0.9);
			shown.push(mesh.visible);
		}

		expect(shown).not.toContain(true);
	});

	it("starts its first flick from the mouth at the moment the animal is roused enough", () => {
		const { tongue, mesh } = snakeHead();
		// Bursts timed from the clock rather than from rousing would have the tongue fully out at this moment.
		const roused = 10 * settings.tongueInterval + settings.tongueFlickTime / 2;

		tongue.update(visualAt(roused), settings.tongueFrom);
		const atFirst = mesh.visible;
		tongue.update(visualAt(roused + settings.tongueFlickTime / 2), settings.tongueFrom);

		expect(atFirst).toBe(false);
		expect(mesh.scale.x).toBeCloseTo(1, 6);
	});

	it("stays in while motion is 0", () => {
		const { tongue, mesh } = snakeHead();

		tongue.update(visualAt(0, 0), 1);
		tongue.update(visualAt(settings.tongueFlickTime / 2, 0), 1);

		expect(mesh.visible).toBe(false);
	});

	it("leaves from the mouth, measured from the head bone", () => {
		const { mesh } = snakeHead();

		const start = mesh.getWorldPosition(new Vector3());

		expect(start.distanceTo(new Vector3(0.35, 0.02, 0))).toBeLessThan(1e-9);
	});

	it("is outlined as strongly as it is told", () => {
		const { mesh } = snakeHead();

		expect(mesh instanceof Mesh && mesh.material instanceof DiscoveryMaterial ? mesh.material.rimStrength.value : null).toBe(0.3);
	});
});
