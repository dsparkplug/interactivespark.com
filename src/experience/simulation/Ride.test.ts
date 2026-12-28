import { describe, expect, it } from "vitest";
import { Ride } from "./Ride";

describe("Ride", () => {
	it("starts and stops", () => {
		const ride = new Ride();

		ride.start();
		const started = ride.active;
		ride.stop();

		expect(started).toBe(true);
		expect(ride.active).toBe(false);
	});

	it("reports a stop near eyes once", () => {
		const ride = new Ride();
		ride.start();

		ride.stopNearEyes();

		expect(ride.active).toBe(false);
		expect(ride.consumeStoppedNearEyes()).toBe(true);
		expect(ride.consumeStoppedNearEyes()).toBe(false);
	});

	it("reports nothing when it was not riding", () => {
		const ride = new Ride();

		ride.stopNearEyes();

		expect(ride.consumeStoppedNearEyes()).toBe(false);
	});
});
