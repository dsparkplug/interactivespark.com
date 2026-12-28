import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { AnimationClip, Color, Mesh, type MeshBasicNodeMaterial, Object3D, Sprite, VectorKeyframeTrack } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { boxModel } from "../../test/gltf";
import type { GlowSpriteMaterial } from "../materials/GlowSpriteMaterial";
import { Simulation } from "../simulation/Simulation";
import { AmbientLifeVisual } from "./AmbientLifeVisual";

const config = withConfig(noPlants);

// A bat whose flying clip moves its wing from 0 to 1 along x over one second, so the wing shows the clip's time.
function batModel(): GLTF {
	const model = boxModel();
	model.scene.name = "Bat";
	const wing = new Object3D();
	wing.name = "Wing";
	model.scene.add(wing);
	const flap = new VectorKeyframeTrack("Wing.position", [0, 1], [0, 0, 0, 1, 0, 0]);
	return { ...model, animations: [new AnimationClip("BatArmature|Bat_Flying", 1, [flap])] };
}

// A simulation with a group of flying foxes crossing the sky, one for each seed.
function flyingGroup(seeds: readonly number[]): Simulation {
	const simulation = new Simulation(1, () => config);
	const flyer = simulation.ambient.flyer;
	Object.assign(flyer, { active: true, age: 1, duration: 10, count: seeds.length, startAzimuth: 0, endAzimuth: 1, elevation: 0.3 });
	seeds.forEach((seed, index) => Object.assign(flyer.members[index] ?? {}, { delay: 0, rise: 0, depth: 0, seed }));
	return simulation;
}

function shownBats(visual: AmbientLifeVisual): Object3D[] {
	return visual.group.children.filter((child) => child.name === "Bat" && child.visible);
}

function wingTimes(visual: AmbientLifeVisual): number[] {
	return shownBats(visual).map((bat) => bat.getObjectByName("Wing")?.position.x ?? Number.NaN);
}

function eyeOpacity(visual: AmbientLifeVisual): number {
	const eye = visual.group.children[0]?.children[0];
	const material = eye instanceof Sprite ? (eye.material as GlowSpriteMaterial) : null;
	return material?.glowOpacity.value ?? Number.NaN;
}

describe("AmbientLifeVisual", () => {
	it("starts each bat's wingbeat at its own point, and keeps every bat beating from there", () => {
		const visual = new AmbientLifeVisual(2);
		const simulation = flyingGroup([250, 1000]);
		visual.applyBatModel(batModel());

		visual.update(simulation.ambient, simulation.rig, 0, config, false);
		const started = wingTimes(visual);
		visual.update(simulation.ambient, simulation.rig, 0.1, config, false);

		expect(started[0]).toBeCloseTo(0.25);
		expect(started[1]).toBeCloseTo(0);
		expect(wingTimes(visual)[0]).toBeCloseTo(0.35);
		expect(wingTimes(visual)[1]).toBeCloseTo(0.1);
	});

	it("draws and warms its bats again once it is disposed and given the model anew", () => {
		const visual = new AmbientLifeVisual(2);
		const simulation = flyingGroup([250, 500]);
		visual.applyBatModel(batModel());
		visual.update(simulation.ambient, simulation.rig, 0, config, true);
		const warmedBefore = visual.warmPending;

		visual.dispose();
		const pendingAfterDispose = visual.warmPending;
		visual.applyBatModel(batModel());
		visual.update(simulation.ambient, simulation.rig, 5, config, false);

		expect(warmedBefore).toBe(0);
		expect(pendingAfterDispose).toBe(2);
		expect(shownBats(visual)).toHaveLength(2);
		expect(wingTimes(visual)[0]).toBeCloseTo(0.25);
		expect(wingTimes(visual)[1]).toBeCloseTo(0.5);
	});

	it("fades a pair of eyes in and out over the configured times", () => {
		const fading = withConfig({ ...noPlants, discoveries: { eyeBlinkLength: 0 }, ambient: { eyeshineFadeIn: 2, eyeshineFadeOut: 4 } });
		const visual = new AmbientLifeVisual(1);
		const simulation = new Simulation(1, () => fading);
		const eyes = simulation.ambient.eyes[0];
		Object.assign(eyes ?? {}, { active: true, x: 0, y: 1, z: -5, age: 1, life: 10, warm: true, seed: 0 });

		visual.update(simulation.ambient, simulation.rig, 0, fading, false);
		const fadingIn = eyeOpacity(visual);
		Object.assign(eyes ?? {}, { age: 9 });
		visual.update(simulation.ambient, simulation.rig, 0, fading, false);

		expect(fadingIn).toBeCloseTo(0.5);
		expect(eyeOpacity(visual)).toBeCloseTo(0.25);
	});

	it("draws the flat flying foxes in the palette's flyer colour", () => {
		const coloured = withConfig({ ...noPlants, palette: { flyer: "#203040" } });
		const visual = new AmbientLifeVisual(0);
		const simulation = flyingGroup([250]);

		visual.update(simulation.ambient, simulation.rig, 0, coloured, false);
		const flyer = visual.group.children.find((child): child is Mesh => child instanceof Mesh && child.visible);
		const material = flyer?.material as MeshBasicNodeMaterial | undefined;

		expect(material?.color.equals(new Color("#203040"))).toBe(true);
	});
});
