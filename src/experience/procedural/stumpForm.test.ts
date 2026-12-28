import { describe, expect, it } from "vitest";
import { stumpProfile, stumpRadius, stumpReach, stumpWobble } from "./stumpForm";

describe("stumpProfile", () => {
	it("flares at the ground and narrows to its radius at the cut", () => {
		expect(stumpProfile(0)).toBeGreaterThan(1.2);
		expect(stumpProfile(0.5)).toBeLessThan(stumpProfile(0.1));
		expect(stumpProfile(1)).toBe(1);
	});
});

describe("stumpRadius", () => {
	const stump = { x: 0, y: 0, z: 0, along: 0, radius: 0.4, height: 0.8, rotation: 0.7, tint: 0 };

	it("scales the profile by the stump's radius and height", () => {
		expect(stumpRadius(stump, 0.4, -0.7)).toBeCloseTo(0.4 * stumpProfile(0.5) * stumpWobble(0));
		expect(stumpRadius(stump, 2, -0.7)).toBeCloseTo(0.4 * stumpWobble(0));
	});

	it("reads the wobble at the angle in the stump's own frame", () => {
		expect(stumpRadius(stump, 0.8, 1)).toBeCloseTo(0.4 * stumpWobble(1.7));
	});
});

describe("stumpReach", () => {
	it("reaches as far as the foot does in any direction", () => {
		const stump = { x: 0, y: 0, z: 0, along: 0, radius: 0.4, height: 0.8, rotation: 0, tint: 0 };
		const widest = Math.max(...Array.from({ length: 720 }, (_, i) => stumpRadius(stump, 0, (i / 720) * Math.PI * 2)));

		expect(stumpReach(stump)).toBeGreaterThanOrEqual(widest);
		expect(stumpReach(stump)).toBeLessThan(widest * 1.02);
	});
});
