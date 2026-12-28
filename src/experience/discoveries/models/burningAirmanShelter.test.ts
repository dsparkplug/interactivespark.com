import { describe, expect, it } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { completeModel } from "../../../test/gltf";
import { visualFrame } from "../../../test/visualFrame";
import { DiscoveryType } from "../../types/Discovery";
import { SceneStep, type ShelterScene } from "../../types/ShelterScene";
import { createBurningAirman, runClip } from "./burningAirmanShelter";

const route = [{ x: 0, z: 0 }, { x: 0, z: 20 }];
// Long after a run along the route, or along the preview's own, has ended and its embers have died.
const runs = 200;

// How far the light on the forest swings, as a share of its mean, while the figure is part way along its run.
function firelightSwing(motion: number): number {
	const context = modelContext(DiscoveryType.BurningAirman);
	const airman = createBurningAirman(completeModel([runClip]), 1, context);
	const { fireColour } = context.light.field;
	airman.settle({ heightAt: () => 0 });
	const scene = { step: SceneStep.Playing, time: 2, route };
	const levels = Array.from({ length: 60 }, (_, index) => {
		airman.update(visualFrame({ time: index / 30, motionTime: (index / 30) * motion, motion, scene }));
		return fireColour.value.r;
	});
	const mean = levels.reduce((sum, level) => sum + level, 0) / levels.length;
	return (Math.max(...levels) - Math.min(...levels)) / mean;
}

// Whether the running figure lights the forest at any of the given times in its scene, which it does only while it shows.
function burns(scene: Partial<ShelterScene>, times: readonly number[]): boolean {
	const context = modelContext(DiscoveryType.BurningAirman);
	const airman = createBurningAirman(completeModel([runClip]), 1, context);
	const { fireColour } = context.light.field;
	airman.settle({ heightAt: () => 0 });
	return times.some((time) => {
		fireColour.value.setScalar(0);
		airman.update(visualFrame({ time, scene: { step: SceneStep.Playing, time, ...scene } }));
		return fireColour.value.r > 0;
	});
}

describe("burning airman", () => {
	const early = [1];
	const late = Array.from({ length: 40 }, (_, index) => runs + index * 0.5);

	it("runs along its route once", () => {
		expect(burns({ route }, early)).toBe(true);
		expect(burns({ route }, late)).toBe(false);
	});

	it("never runs in the forest without a route", () => {
		expect(burns({}, [...early, ...late])).toBe(false);
	});

	it("lights the forest more steadily under reduced motion, and without a flicker at 0", () => {
		const full = firelightSwing(1);

		expect(full).toBeGreaterThan(0.1);
		expect(firelightSwing(0.35)).toBeLessThan(full * 0.4);
		expect(firelightSwing(0)).toBeCloseTo(0);
	});

	it("runs over and over on the preview page", () => {
		expect(burns({ preview: true }, early)).toBe(true);
		expect(burns({ preview: true }, late)).toBe(true);
	});
});
