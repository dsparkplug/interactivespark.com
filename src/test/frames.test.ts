import { describe, expect, it } from "vitest";
import { Simulation } from "../experience/simulation/Simulation";
import { noPlants, withConfig } from "./configs";
import { frame, runUntil } from "./frames";

const config = withConfig(noPlants);

describe("runUntil", () => {
	it("stops ticking on the frame that done first returns true", () => {
		const simulation = new Simulation(1, () => config);

		runUntil(simulation, 1, () => simulation.clock.elapsed >= 15 * frame - 1e-9);

		expect(simulation.clock.elapsed).toBeCloseTo(15 * frame, 9);
	});

	it("ticks for the whole time when done never returns true", () => {
		const simulation = new Simulation(1, () => config);

		runUntil(simulation, 0.5, () => false);

		expect(simulation.clock.elapsed).toBeCloseTo(0.5, 9);
	});

	it("does not tick at all when done already returns true", () => {
		const simulation = new Simulation(1, () => config);

		runUntil(simulation, 1, () => true);

		expect(simulation.clock.elapsed).toBe(0);
	});

	it("calls beforeTick once before each frame", () => {
		const simulation = new Simulation(1, () => config);
		const seenAt: number[] = [];

		runUntil(simulation, 1, () => seenAt.length === 3, () => seenAt.push(simulation.clock.elapsed));

		expect(seenAt).toEqual([0, frame, 2 * frame]);
	});
});
