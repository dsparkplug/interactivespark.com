import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { frame } from "../../../test/frames";
import { stepThreat, tongueExtension, turnTowards } from "./threatMotion";

const settings = defaultConfig.discoveries;

function settleFor(level: number, target: number, seconds: number): number {
	let current = level;
	for (let elapsed = 0; elapsed < seconds; elapsed += frame)
		current = stepThreat(current, target, frame, settings);
	return current;
}

describe("stepThreat", () => {
	it("rises more quickly than it settles", () => {
		const risen = settleFor(0, 1, 0.5);
		const settled = 1 - settleFor(1, 0, 0.5);

		expect(risen).toBeGreaterThan(settled);
	});

	it("returns to rest once the spark has moved away", () => {
		expect(settleFor(1, 0, 10)).toBeLessThan(0.01);
	});
});

describe("turnTowards", () => {
	it("turns a head facing +X by a positive angle towards a point on its -Z side", () => {
		expect(turnTowards(1, -1, 0, Math.PI)).toBeCloseTo(Math.PI / 4, 9);
	});

	it("measures the turn from the way the head faces", () => {
		expect(turnTowards(0, 1, -Math.PI / 4, Math.PI)).toBeCloseTo(-Math.PI / 4, 9);
	});

	it("takes the shorter way round", () => {
		expect(turnTowards(-1, 1, Math.PI * 0.75, Math.PI)).toBeCloseTo(Math.PI / 2, 9);
	});

	it("limits the turn either way", () => {
		expect(turnTowards(-1, 0.1, 0, 1.2)).toBe(-1.2);
		expect(turnTowards(-1, -0.1, 0, 1.2)).toBe(1.2);
	});

	it("turns nowhere for a point at the head itself", () => {
		expect(turnTowards(0, 0, 0, 1)).toBe(0);
	});
});

describe("tongueExtension", () => {
	const midFlick = settings.tongueFlickTime / 2;

	it("keeps the tongue in until the animal is roused enough", () => {
		expect(tongueExtension(midFlick, settings.tongueFrom - 0.01, settings)).toBe(0);
	});

	it("has the tongue fully out halfway through a flick", () => {
		expect(tongueExtension(midFlick, 1, settings)).toBeCloseTo(1, 9);
	});

	it("flicks the set number of times and then pauses until the next burst", () => {
		const afterBurst = settings.tongueFlicks * settings.tongueFlickTime + midFlick;
		const nextBurst = settings.tongueInterval + midFlick;

		expect(tongueExtension(afterBurst, 1, settings)).toBe(0);
		expect(tongueExtension(nextBurst, 1, settings)).toBeCloseTo(1, 9);
	});
});
