import { describe, expect, it } from "vitest";
import { clamp, clampedTurn, dampAngle, degreesToRadians, tanHalfFov, wrapAngle } from "./math";

describe("clamp", () => {
	it("keeps a value inside the range unchanged", () => {
		expect(clamp(0.4, 0, 1)).toBe(0.4);
	});

	it("limits a value below the range to the minimum", () => {
		expect(clamp(-3, -1, 1)).toBe(-1);
	});

	it("limits a value above the range to the maximum", () => {
		expect(clamp(7, 0, 5)).toBe(5);
	});
});

describe("wrapAngle", () => {
	it("brings an angle past a half turn round to the other side", () => {
		expect(wrapAngle(Math.PI * 1.5)).toBeCloseTo(-Math.PI / 2, 10);
	});

	it("leaves an angle already within a half turn alone", () => {
		expect(wrapAngle(-1)).toBeCloseTo(-1, 10);
	});
});

describe("clampedTurn", () => {
	it("turns the shorter way round", () => {
		expect(clampedTurn(Math.PI * 1.9, Math.PI)).toBeCloseTo(-Math.PI * 0.1, 10);
	});

	it("limits the turn either way", () => {
		expect([clampedTurn(2, 0.5), clampedTurn(-2, 0.5)]).toEqual([0.5, -0.5]);
	});
});

describe("dampAngle", () => {
	it("approaches the target across the half-turn seam rather than the long way round", () => {
		const current = Math.PI - 0.1;
		const target = -Math.PI + 0.1;

		const next = dampAngle(current, target, 5, 1 / 60);

		expect(wrapAngle(next - current)).toBeGreaterThan(0);
		expect(wrapAngle(target - next)).toBeLessThan(0.2);
	});

	it("is frame-rate independent", () => {
		let sixty = 3;
		let thirty = 3;

		for (let i = 0; i < 60; i++)
			sixty = dampAngle(sixty, -3, 3, 1 / 60);
		for (let i = 0; i < 30; i++)
			thirty = dampAngle(thirty, -3, 3, 1 / 30);

		expect(sixty).toBeCloseTo(thirty, 10);
	});
});

describe("degreesToRadians", () => {
	it("gives a half turn for 180 degrees", () => {
		expect(degreesToRadians(180)).toBeCloseTo(Math.PI, 12);
	});
});

describe("tanHalfFov", () => {
	it("gives one for a ninety-degree field of view", () => {
		expect(tanHalfFov({ fov: 90, aspect: 2 })).toBeCloseTo(1, 12);
	});

	it("ignores the aspect, which only widens the view", () => {
		expect(tanHalfFov({ fov: 50, aspect: 0.5 })).toBe(tanHalfFov({ fov: 50, aspect: 3 }));
	});
});
