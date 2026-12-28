import { describe, expect, it } from "vitest";
import { damp, Spring } from "./Spring";

describe("Spring", () => {
	it("settles on the target without overshooting", () => {
		const spring = new Spring(0);
		let maximum = 0;

		for (let i = 0; i < 600; i++)
			maximum = Math.max(maximum, spring.step(1, 6, 1 / 60));

		expect(spring.value).toBeCloseTo(1, 4);
		expect(maximum).toBeLessThanOrEqual(1 + 1e-9);
	});

	it("gives the same result for one large step as for many small ones of the same total", () => {
		const coarse = new Spring(0);
		const fine = new Spring(0);

		coarse.step(1, 4, 0.5);
		for (let i = 0; i < 500; i++)
			fine.step(1, 4, 0.001);

		expect(coarse.value).toBeCloseTo(fine.value, 2);
	});

	it("moves faster with a higher frequency", () => {
		const slow = new Spring(0);
		const fast = new Spring(0);

		slow.step(1, 1, 0.1);
		fast.step(1, 10, 0.1);

		expect(fast.value).toBeGreaterThan(slow.value);
	});
});

describe("damp", () => {
	it("is frame-rate independent", () => {
		let sixty = 0;
		let thirty = 0;

		for (let i = 0; i < 60; i++)
			sixty = damp(sixty, 1, 3, 1 / 60);
		for (let i = 0; i < 30; i++)
			thirty = damp(thirty, 1, 3, 1 / 30);

		expect(sixty).toBeCloseTo(thirty, 10);
	});
});
