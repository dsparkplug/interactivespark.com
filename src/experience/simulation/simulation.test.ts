import { describe, expect, it } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { activeChunks } from "../../test/forestChunks";
import { runSimulation } from "../../test/frames";
import { holdOnTrack, pointAway, steerOnTrack } from "../../test/guideSpark";
import { MovementState } from "../types/MovementState";
import { Simulation } from "./Simulation";

const config = withConfig(noPlants);

describe("Simulation", () => {
	it("starts with the configured field of view before the canvas reports its size", () => {
		const narrow = withConfig({ ...noPlants, travel: { fov: 40 } });

		const simulation = new Simulation(7, () => narrow);

		expect(simulation.viewport.fov).toBe(40);
	});

	it("flies the spark at its full distance while travelling and brings it back nearer once stopped", () => {
		const simulation = new Simulation(7, () => config);
		simulation.setViewport(16 / 9, config.travel.fov);

		holdOnTrack(simulation, 4);
		const travelling = simulation.spark.distance;
		pointAway(simulation, 6);

		expect(travelling).toBeCloseTo(config.spark.distance, 1);
		expect(simulation.spark.distance).toBeCloseTo(config.spark.stillDistance, 1);
	});

	it("settles the spark near the resting point a paused discovery is placed around, after coasting to a stop", () => {
		const simulation = new Simulation(7, () => config);
		simulation.setViewport(16 / 9, config.travel.fov);
		holdOnTrack(simulation, 4);
		const resting = { x: 0, z: 0 };
		let paused = false;

		pointAway(simulation, 8, () => {
			if (paused || simulation.movement.state === MovementState.Moving)
				return;

			paused = true;
			resting.x = simulation.spark.resting.x;
			resting.z = simulation.spark.resting.z;
		});

		const { position } = simulation.spark;
		expect(paused).toBe(true);
		expect(Math.hypot(position.x - resting.x, position.z - resting.z)).toBeLessThan(0.5);
	});

	it("plays the same visit at 30, 60 and 144 frames a second", () => {
		const uncued = withConfig({ ...noPlants, discoveries: { cueProbability: 0 } });
		const visit = (rate: number): Readonly<Record<string, number>> => {
			const simulation = new Simulation(7, () => uncued);
			simulation.setViewport(16 / 9, uncued.travel.fov);
			for (let i = 0; i < 12 * rate; i++) {
				if (i < 8 * rate)
					steerOnTrack(simulation);
				else
					simulation.pointer.setPosition(0.8, -0.1);
				simulation.tick(1 / rate);
			}
			const { position } = simulation.spark;
			return { travelled: simulation.travel.distance, x: position.x, y: position.y, z: position.z, glow: simulation.light.shape.glowRadius };
		};
		const sixty = visit(60);
		// Within 5 cm after 50 m of trail.
		const close = Object.fromEntries(Object.entries(sixty).map(([name, value]) => [name, expect.closeTo(value, 1)]));

		expect(sixty.travelled).toBeGreaterThan(40);
		expect(visit(30)).toEqual(close);
		expect(visit(144)).toEqual(close);
	});

	it("travels while the guide points down the track and widens the glow when it pauses", () => {
		// A cue glinting where the pointer rests would draw a glide towards it.
		const uncued = withConfig({ ...noPlants, discoveries: { cueProbability: 0 } });
		const simulation = new Simulation(7, () => uncued);
		simulation.setViewport(16 / 9, uncued.travel.fov);

		holdOnTrack(simulation, 3);
		const movingRadius = simulation.light.shape.glowRadius;
		const travelled = simulation.travel.distance;
		pointAway(simulation, 5);

		expect(travelled).toBeGreaterThan(1);
		expect(simulation.movement.state).toBe(MovementState.LongPause);
		expect(simulation.light.shape.glowRadius).toBeGreaterThan(movingRadius * 2);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("turns the camera towards a pointer held at the side of a portrait screen beyond its usual yaw", () => {
		const portrait = new Simulation(7, () => config);
		const landscape = new Simulation(7, () => config);
		portrait.setViewport(9 / 19.5, config.travel.fov);
		landscape.setViewport(16 / 9, config.travel.fov);
		const turn = (simulation: Simulation): number => {
			const { forward } = simulation.rig;
			const { forward: reference } = simulation.track.view;
			return Math.atan2(forward.x * reference.z - forward.z * reference.x, forward.x * reference.x + forward.z * reference.z);
		};

		for (const simulation of [portrait, landscape]) {
			simulation.pointer.setPosition(1, -0.1);
			runSimulation(simulation, 3);
		}

		expect(Math.abs(turn(portrait))).toBeGreaterThan(Math.abs(turn(landscape)) + 0.3);
	});

	it("keeps the spark above the ground", () => {
		const simulation = new Simulation(3, () => config);
		simulation.pointer.setPosition(0, -1);

		runSimulation(simulation, 2);

		expect(simulation.snapshot().sparkHeightAboveGround).toBeGreaterThanOrEqual(config.spark.minHeight - 1e-6);
	});

	it("is deterministic for the same seed and input", () => {
		const a = new Simulation(11, () => config);
		const b = new Simulation(11, () => config);

		holdOnTrack(a, 4);
		holdOnTrack(b, 4);

		expect(a.snapshot()).toEqual(b.snapshot());
		expect(a.rig.position).toEqual(b.rig.position);
	});

	it("keeps the forest generated around the traveller as it moves", () => {
		const simulation = new Simulation(9, () => config);
		const initial = activeChunks(simulation.forest).map((chunk) => chunk.index);

		holdOnTrack(simulation, 15);
		const later = activeChunks(simulation.forest).map((chunk) => chunk.index).sort((a, b) => a - b);
		const current = Math.floor(simulation.travel.distance / config.chunks.length);

		expect(initial.length).toBe(config.chunks.ahead + config.chunks.behind + 1);
		expect(later).toContain(current + config.chunks.ahead);
		expect(later).not.toContain(current - config.chunks.behind - 1);
	});

	it("lays a trail while moving", () => {
		const simulation = new Simulation(5, () => config);

		holdOnTrack(simulation, 1);

		expect(simulation.trail.size).toBeGreaterThan(5);
	});
});
