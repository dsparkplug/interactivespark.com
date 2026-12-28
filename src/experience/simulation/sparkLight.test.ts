import { describe, expect, it } from "vitest";
import { defaultConfig, noPlants, withConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import { holdOnTrack, pointAway, travelThenPause } from "../../test/guideSpark";
import { slowTestTimeout } from "../../test/timeouts";
import type { TrailLocation, TrailSample } from "../procedural/TrailCurve";
import { vec3 } from "../shared/vec3";
import { MovementState } from "../types/MovementState";
import { Simulation } from "./Simulation";
import { settledTorch, SparkLight, type SparkLightInput } from "./SparkLight";

const straight = withConfig({ ...noPlants, terrain: { windingAmount: 0 } });
const winding = withConfig({ ...noPlants, terrain: { windingAmount: 1.6, windingFrequency: 0.06 } });

function headingTo(fromX: number, fromZ: number, toX: number, toZ: number): number {
	return Math.atan2(toX - fromX, toZ - fromZ);
}

function angleBetween(a: number, b: number): number {
	return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

// A SparkLight fed the simulation's own trail and ground, with the rest of its input set by the test.
function lightInput(simulation: Simulation, overrides: Partial<SparkLightInput> = {}): Readonly<SparkLightInput> {
	return {
		state: MovementState.Moving,
		backingUp: false,
		spark: simulation.spark.position,
		camera: simulation.rig.position,
		trail: simulation.trailCurve,
		ground: simulation.ground,
		near: simulation.travel.distance + simulation.spark.distance,
		guided: true,
		time: 0,
		drawnTo: null,
		boost: 0,
		smother: 0,
		...overrides,
	};
}

describe("SparkLight", () => {
	it("turns its beam to what draws it in place of the pointer, and back once nothing does", () => {
		const simulation = new Simulation(4, () => straight);
		holdOnTrack(simulation, 1);
		const { x, z } = simulation.spark.position;
		const light = new SparkLight(1, straight.light);
		const shine = (drawnTo: SparkLightInput["drawnTo"]): void =>
			runFrames(3, () => light.update(lightInput(simulation, { drawnTo }), frame, straight));

		shine(null);
		const pointed = light.heading;
		shine({ x: x + 5, z });
		const drawn = light.heading;
		shine(null);

		expect(angleBetween(drawn, Math.PI / 2)).toBeLessThan(0.05);
		expect(angleBetween(light.heading, pointed)).toBeLessThan(0.05);
	});

	it("keeps its glow on the spark and its beam starting the light's height above it", () => {
		const raised = withConfig({ ...noPlants, terrain: { windingAmount: 1.6, windingFrequency: 0.06 }, light: { height: 0.7 } });
		const simulation = new Simulation(4, () => raised);
		let furthest = 0;

		travelThenPause(simulation, 3, 4, () => {
			const { glowCentre, origin } = simulation.light.shape;
			const spark = simulation.spark.position;
			furthest = Math.max(furthest, Math.hypot(glowCentre.x - spark.x, glowCentre.y - spark.y, glowCentre.z - spark.z));
			furthest = Math.max(furthest, Math.hypot(origin.x - spark.x, origin.y - spark.y - 0.7, origin.z - spark.z));
		});

		expect(furthest).toBeCloseTo(0, 9);
	});

	it("points down the trail ahead until the pointer has moved", () => {
		const simulation = new Simulation(4, () => winding);
		const location: TrailLocation = { along: 0, lateral: 0 };
		const ahead: TrailSample = { x: 0, z: 0, heading: 0 };

		simulation.tick(frame);

		const spark = simulation.spark.position;
		const near = simulation.travel.distance + simulation.spark.distance;
		simulation.trailCurve.locate(spark.x, spark.z, near - 8, near + 8, location);
		simulation.trailCurve.pointAt(location.along + defaultConfig.light.aimDistance, location.lateral, ahead);
		expect(angleBetween(simulation.light.heading, headingTo(spark.x, spark.z, ahead.x, ahead.z))).toBeLessThan(0.05);
	});

	it("follows the pointer, through the spark, while travelling", () => {
		const simulation = new Simulation(4, () => straight);
		const light = new SparkLight(1, straight.light);
		const camera = vec3(0, 3, 0);
		const spark = vec3(-4, 1, 3);

		for (let i = 0; i < 120; i++)
			light.update(lightInput(simulation, { camera, spark }), frame, straight);

		expect(angleBetween(light.heading, headingTo(camera.x, camera.z, spark.x, spark.z))).toBeLessThan(0.01);
	});

	it("tips the beam down to meet the aim height above the ground at the aim distance", () => {
		const simulation = new Simulation(4, () => straight);
		holdOnTrack(simulation, 2);

		const { origin, direction } = simulation.light.shape;
		const { aimDistance, aimHeight } = straight.light;
		const across = Math.hypot(direction.x, direction.z);
		const x = origin.x + (direction.x / across) * aimDistance;
		const z = origin.z + (direction.z / across) * aimDistance;
		const y = origin.y + (direction.y / across) * aimDistance;
		expect(y).toBeCloseTo(simulation.ground.heightAt(x, z) + aimHeight, 5);
	});

	it("widens and shortens the beam and widens the glow on pausing", () => {
		const simulation = new Simulation(4, () => straight);
		holdOnTrack(simulation, 3);
		const before = { ...simulation.light.shape, angle: simulation.light.beamAngle };

		pointAway(simulation, 8);

		const after = simulation.light.shape;
		expect(simulation.movement.state).toBe(MovementState.LongPause);
		expect(simulation.light.beamAngle).toBeGreaterThan(before.angle);
		expect(after.range).toBeLessThan(before.range);
		expect(after.glowRadius).toBeGreaterThan(before.glowRadius);
	});

	it("widens the glow towards its long-pause radius and narrows it again more quickly", () => {
		const simulation = new Simulation(4, () => straight);
		const light = new SparkLight(1, straight.light);
		const { moving, longPause } = straight.light.glowRadius;
		const run = (state: MovementState, seconds: number): void => {
			runFrames(seconds, () => light.update(lightInput(simulation, { state }), frame, straight));
		};

		run(MovementState.LongPause, 1);
		const widenedAfterOneSecond = light.shape.glowRadius - moving;
		run(MovementState.LongPause, 6);
		const fullyWidened = light.shape.glowRadius;
		run(MovementState.Moving, 1);
		const narrowedAfterOneSecond = fullyWidened - light.shape.glowRadius;

		expect(fullyWidened).toBeCloseTo(longPause, 1);
		expect(narrowedAfterOneSecond).toBeGreaterThan(widenedAfterOneSecond);
	});

	it("holds its shape while the traveller backs up", () => {
		const simulation = new Simulation(4, () => straight);
		const light = new SparkLight(1, straight.light);
		for (let i = 0; i < 30; i++)
			light.update(lightInput(simulation, { state: MovementState.LongPause }), frame, straight);
		const { glowRadius, range, edgeCosine } = light.shape;
		const heading = light.heading;

		for (let i = 0; i < 60; i++)
			light.update(lightInput(simulation, { state: MovementState.LongPause, backingUp: true }), frame, straight);

		expect(light.shape.glowRadius).toBe(glowRadius);
		expect(light.shape.range).toBe(range);
		expect(light.shape.edgeCosine).toBe(edgeCosine);
		expect(light.heading).toBe(heading);
	});

	it("spreads in a pause after backing up as in any other pause", { timeout: slowTestTimeout }, () => {
		const glowAfterPause = (backUp: boolean): number => {
			const simulation = new Simulation(4, () => straight);
			holdOnTrack(simulation, 3);
			if (backUp) {
				simulation.pointer.setBraking(true, 0.5);
				runFrames(1.5, () => simulation.tick(frame));
				simulation.pointer.setBraking(false);
			}
			pointAway(simulation, 10);
			return simulation.light.shape.glowRadius;
		};

		const afterBackingUp = glowAfterPause(true);

		expect(afterBackingUp).toBeCloseTo(glowAfterPause(false), 1);
	});

	it("predicts with settle the torch that a long pause brings at a resting spark and heading", () => {
		const simulation = new Simulation(4, () => winding);
		const settings = withConfig({ light: { flicker: 0 } }, winding);
		const light = new SparkLight(1, settings.light);
		runFrames(12, () => light.update(lightInput(simulation, { state: MovementState.LongPause }), frame, settings));

		const settled = SparkLight.settle(
			MovementState.LongPause,
			simulation.spark.position,
			light.heading,
			simulation.ground,
			settings,
			settledTorch(),
		);

		expect(settled.glowIntensity).toBeCloseTo(light.glowIntensity, 3);
		expect(settled.beamIntensity).toBe(light.beamIntensity);
		expect(settled.shape.glowRadius).toBeCloseTo(light.shape.glowRadius, 3);
		expect(settled.shape.range).toBeCloseTo(light.shape.range, 3);
		expect(settled.shape.edgeCosine).toBeCloseTo(light.shape.edgeCosine, 4);
		expect(settled.shape.innerCosine).toBeCloseTo(light.shape.innerCosine, 4);
		expect(settled.shape.origin).toEqual(light.shape.origin);
		for (const axis of ["x", "y", "z"] as const)
			expect(settled.shape.direction[axis]).toBeCloseTo(light.shape.direction[axis], 9);
	});

	it("settles on about the heading predicted as the pause begins", { timeout: slowTestTimeout }, () => {
		// Looking at a discovery leads the visitor on towards it, and finding one can stop them before they look away. Either
		// changes where they come to rest, so there are none here.
		const alone = withConfig({ ...noPlants, discoveries: { revealProbability: 0, cueProbability: 0 } });
		const errors: number[] = [];

		for (let seed = 1; seed <= 10; seed++) {
			const simulation = new Simulation(seed, () => alone);
			simulation.setViewport(16 / 9, alone.travel.fov);
			holdOnTrack(simulation, 4);
			let predicted: number | null = null;
			pointAway(simulation, 8, () => {
				if (predicted === null && simulation.movement.state !== MovementState.Moving)
					predicted = simulation.spark.restingHeading;
			});
			if (predicted !== null)
				errors.push(angleBetween(simulation.light.heading, predicted));
		}

		// The camera's turn while it coasts is not predicted, so a few degrees remain, which placement's margin absorbs.
		const degrees = errors.map((error) => (error * 180) / Math.PI).sort((a, b) => a - b);
		expect(degrees).toHaveLength(10);
		expect(degrees[degrees.length / 2]).toBeLessThan(6);
		expect(Math.max(...degrees)).toBeLessThan(20);
	});

	it("adds the pulse boost to the glow without changing the shape or the beam", () => {
		const simulation = new Simulation(4, () => straight);
		const settings = withConfig({ ...noPlants, light: { flicker: 0 } });
		const plain = new SparkLight(1, settings.light);
		const boosted = new SparkLight(1, settings.light);

		plain.update(lightInput(simulation), frame, settings);
		boosted.update(lightInput(simulation, { boost: 10 }), frame, settings);

		expect(boosted.glowIntensity).toBeCloseTo(plain.glowIntensity + 10, 5);
		expect(boosted.beamIntensity).toBe(plain.beamIntensity);
		expect(boosted.shape).toEqual(plain.shape);
	});

	it("puts the glow and the beam out by the smother, leaving the torch's shape alone", () => {
		const simulation = new Simulation(4, () => straight);
		const settings = withConfig({ ...noPlants, light: { flicker: 0 } });
		const plain = new SparkLight(1, settings.light);
		const half = new SparkLight(1, settings.light);
		const out = new SparkLight(1, settings.light);

		plain.update(lightInput(simulation), frame, settings);
		half.update(lightInput(simulation, { smother: 0.5 }), frame, settings);
		out.update(lightInput(simulation, { smother: 1 }), frame, settings);

		expect(half.glowIntensity).toBeCloseTo(plain.glowIntensity / 2, 5);
		expect(half.beamIntensity).toBeCloseTo(plain.beamIntensity / 2, 5);
		expect([out.glowIntensity, out.beamIntensity, out.lit]).toEqual([0, 0, 0]);
		expect(out.shape).toEqual(plain.shape);
	});
});
