import { describe, expect, it } from "vitest";
import { FrameClock } from "./FrameClock";

describe("FrameClock", () => {
	it("passes through deltas below the cap and accumulates elapsed time", () => {
		const clock = new FrameClock(0.1);

		const first = clock.tick(0.016);
		const second = clock.tick(0.02);

		expect(first).toBeCloseTo(0.016);
		expect(second).toBeCloseTo(0.02);
		expect(clock.elapsed).toBeCloseTo(0.036);
		expect(clock.frameCount).toBe(2);
	});

	it("caps a long delta from a backgrounded tab", () => {
		const clock = new FrameClock(0.1);

		const delta = clock.tick(5);

		expect(delta).toBe(0.1);
		expect(clock.elapsed).toBe(0.1);
	});

	it("gives the step a frame would advance time by, capped and kept finite, without advancing it", () => {
		const clock = new FrameClock(0.1);
		clock.tick(0.02);

		const steps = [clock.step(0.016), clock.step(5), clock.step(-1), clock.step(Number.POSITIVE_INFINITY)];

		expect(steps[0]).toBeCloseTo(0.016);
		expect(steps.slice(1)).toEqual([0.1, 0, 0]);
		expect(clock.elapsed).toBeCloseTo(0.02);
		expect(clock.delta).toBeCloseTo(0.02);
		expect(clock.frameCount).toBe(1);
	});

	it("treats a negative delta as zero", () => {
		const clock = new FrameClock(0.1);

		expect(clock.tick(-1)).toBe(0);
	});

	it("treats a delta that is not a finite number as zero, so elapsed time stays a number", () => {
		const clock = new FrameClock(0.1);

		const delta = clock.tick(Number.NaN);

		expect(delta).toBe(0);
		expect(clock.elapsed).toBe(0);
	});
});
