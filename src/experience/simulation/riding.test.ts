import { describe, expect, it } from "vitest";
import { cueingConfig, defaultConfig, eagerConfig, noPlants, withConfig } from "../../test/configs";
import { runSimulation, runUntil } from "../../test/frames";
import { slowTestTimeout } from "../../test/timeouts";
import type { ExperienceConfig } from "../config/schema";
import { DiscoveryOrigin, DiscoveryType, isRevealed } from "../types/Discovery";
import { Simulation } from "./Simulation";

const easy = withConfig({ ...noPlants, accessibility: { easyMovement: true } });
const easyCueing = withConfig({ accessibility: { easyMovement: true } }, cueingConfig);
const easyStopping = withConfig({ accessibility: { easyMovement: true, stopForEyes: true } }, cueingConfig);
const animalCues = Object.values(DiscoveryType).filter((type) => type !== DiscoveryType.Music);

function riding(config: ExperienceConfig, seed = 1): Simulation {
	const simulation = new Simulation(seed, () => config, { discoveryTypes: animalCues });
	simulation.setViewport(16 / 9, config.travel.fov);
	simulation.ride.start();
	return simulation;
}

describe("easy movement", () => {
	it("rides along the trail with no pointer input", () => {
		const simulation = riding(easy);

		runSimulation(simulation, 4);

		expect(simulation.pointer.hasInput).toBe(false);
		expect(simulation.travel.distance).toBeGreaterThan(4);
		expect(simulation.movement.isMoving).toBe(true);
	});

	it("rides at rideSpeed as a share of the top speed", () => {
		const simulation = riding(withConfig({ accessibility: { rideSpeed: 0.25 } }, easy));

		runSimulation(simulation, 8);

		expect(simulation.travel.speed).toBeCloseTo(0.25 * easy.travel.maxSpeed, 1);
	});

	it("comes to rest once the ride stops", () => {
		const simulation = riding(easy);
		runSimulation(simulation, 3);

		simulation.ride.stop();
		runSimulation(simulation, 6);

		expect(simulation.travel.speed).toBeLessThan(0.01);
		expect(simulation.movement.isMoving).toBe(false);
	});

	it("ignores the ride, and ends it, while easy movement is off", () => {
		const simulation = riding(defaultConfig);

		runSimulation(simulation, 3);

		expect(simulation.travel.distance).toBe(0);
		expect(simulation.ride.active).toBe(false);
	});

	it("rides past travel cues unless asked to stop for them", () => {
		const simulation = riding(easyCueing);
		let cued = false;

		runSimulation(simulation, 12, () => {
			cued ||= simulation.discoveries.active?.origin === DiscoveryOrigin.Travel;
		});

		expect(cued).toBe(true);
		expect(simulation.ride.active).toBe(true);
	});

	it("stops by itself only where waiting lets the light reveal the cue ahead", { timeout: slowTestTimeout }, () => {
		const outcomes = Array.from({ length: 8 }, (_, index) => {
			const simulation = riding(easyStopping, index + 1);
			runUntil(simulation, 20, () => !simulation.ride.active);
			if (simulation.ride.active)
				return null;

			const stoppedNearEyes = simulation.ride.consumeStoppedNearEyes();
			const cue = simulation.discoveries.active;
			runUntil(simulation, 15, () => cue !== null && isRevealed(cue));
			return { stoppedNearEyes, travelCue: cue?.origin === DiscoveryOrigin.Travel, revealed: cue !== null && isRevealed(cue) };
		}).filter((outcome) => outcome !== null);

		expect(outcomes.length).toBeGreaterThanOrEqual(3);
		expect(outcomes).toEqual(outcomes.map(() => ({ stoppedNearEyes: true, travelCue: true, revealed: true })));
	});

	describe("halted at a discovery the pointer rests on", () => {
		function restPointer(simulation: Simulation): void {
			const screen = simulation.snapshot().discovery?.screen;
			if (screen && simulation.rideGoing)
				simulation.pointer.setPosition(screen.x, screen.y);
		}

		// Rides up to the first discovery with the pointer on it, then leaves the pointer where it is.
		function halted(): Simulation {
			const simulation = riding(easyCueing);
			runUntil(simulation, 30, () => simulation.attention.arrival < 1, () => restPointer(simulation));
			runUntil(simulation, 10, () => !simulation.rideGoing, () => restPointer(simulation));
			return simulation;
		}

		function travelledIn(simulation: Simulation, seconds: number): number {
			const before = simulation.travel.distance;
			runSimulation(simulation, seconds);
			return simulation.travel.distance - before;
		}

		it("waits there while nothing is pressed or moved", () => {
			const simulation = halted();
			runSimulation(simulation, 2);

			expect(travelledIn(simulation, 10)).toBeLessThan(0.1);
			expect(simulation.ride.active).toBe(true);
			expect(simulation.rideGoing).toBe(false);
		});

		it("carries on past it when the visitor asks to ride again", () => {
			const simulation = halted();
			const discovery = simulation.discoveries.active;

			simulation.ride.start();
			runSimulation(simulation, 1);

			expect(simulation.rideGoing).toBe(true);
			expect(travelledIn(simulation, 8)).toBeGreaterThan(easy.travel.approachStandoff * 2);
			expect(simulation.discoveries.active).not.toBe(discovery);
		});

		it("carries on past it when the visitor stops the ride there and starts it again", () => {
			const simulation = halted();
			simulation.ride.stop();
			runSimulation(simulation, 2);

			simulation.ride.start();

			expect(travelledIn(simulation, 8)).toBeGreaterThan(easy.travel.approachStandoff * 2);
		});

		it("carries on once the pointer moves off it", () => {
			const simulation = halted();

			simulation.pointer.moveBy(0, -0.6);

			expect(travelledIn(simulation, 8)).toBeGreaterThan(easy.travel.approachStandoff * 2);
		});

		it("still halts when the visitor asks to ride before reaching it", () => {
			const simulation = riding(easyCueing);
			runUntil(simulation, 30, () => simulation.attention.arrival < 1, () => restPointer(simulation));

			simulation.ride.start();
			runUntil(simulation, 10, () => !simulation.rideGoing, () => restPointer(simulation));

			expect(simulation.ride.active).toBe(true);
			expect(simulation.rideGoing).toBe(false);
		});
	});

	it("places pause discoveries for a visitor who has only ridden, never moving the pointer", () => {
		const simulation = riding(withConfig({ accessibility: { easyMovement: true } }, eagerConfig));
		runSimulation(simulation, 3);

		simulation.ride.stop();
		runUntil(simulation, 10, () => simulation.discoveries.active !== null);

		expect(simulation.pointer.hasInput).toBe(false);
		expect(simulation.discoveries.active?.origin).toBe(DiscoveryOrigin.Pause);
	});
});
