import { describe, expect, it } from "vitest";
import {
	analyseFlashes,
	findTransitions,
	flashAreas,
	type FrameReading,
	largestChange,
	mostInOneSecond,
	readFrame,
	relativeLuminance,
	saturatedRed,
} from "./flashAnalysis";

const fps = 60;

// One area's luminance, the same in every frame given, so a test can describe a flash as a series of levels.
function readingsOf(levels: readonly number[]): FrameReading[] {
	return levels.map((level) => ({ luminance: Float64Array.of(level), red: Float64Array.of(0) }));
}

// A square wave between two levels, switching the given number of times a second, for the given seconds.
function squareWave(low: number, high: number, switchesPerSecond: number, seconds: number): number[] {
	const framesPerSwitch = fps / switchesPerSecond;
	return Array.from({ length: fps * seconds }, (_, frame) => (Math.floor(frame / framesPerSwitch) % 2 === 0 ? low : high));
}

describe("relativeLuminance", () => {
	it("is 0 for black and 1 for white", () => {
		expect(relativeLuminance(0, 0, 0)).toBe(0);
		expect(relativeLuminance(255, 255, 255)).toBeCloseTo(1, 10);
	});

	it("follows the sRGB curve, so mid grey is about a fifth as bright as white", () => {
		expect(relativeLuminance(128, 128, 128)).toBeCloseTo(0.216, 3);
	});
});

describe("saturatedRed", () => {
	it("measures pure red at the full scale", () => {
		expect(saturatedRed(255, 0, 0)).toBe(320);
	});

	it("ignores an orange that is not at least 80% red", () => {
		expect(saturatedRed(255, 120, 0)).toBe(0);
	});
});

describe("flashAreas", () => {
	it("covers the whole frame, with the last areas against the far edges", () => {
		const areas = flashAreas(100, 50, 40, 30, 25);

		expect(areas.map(({ x, y }) => [x, y])).toEqual([[0, 0], [25, 0], [50, 0], [60, 0], [0, 20], [25, 20], [50, 20], [60, 20]]);
	});
});

describe("readFrame", () => {
	it("gives each area the mean luminance of its pixels", () => {
		const white = [255, 255, 255];
		const black = [0, 0, 0];
		const pixels = Uint8Array.from([...white, ...black, ...white, ...white]);

		const reading = readFrame(pixels, 2, 2, 3, [{ x: 0, y: 0, width: 2, height: 2 }, { x: 0, y: 1, width: 2, height: 1 }]);

		expect(reading.luminance[0]).toBeCloseTo(0.75, 10);
		expect(reading.luminance[1]).toBeCloseTo(1, 10);
	});
});

describe("findTransitions", () => {
	it("counts a slow fade as one transition", () => {
		const fade = Array.from({ length: 120 }, (_, frame) => frame / 119);

		expect(findTransitions(fade, 0.1, 0.8)).toEqual([119]);
	});

	it("ignores flicker smaller than the threshold", () => {
		const flicker = squareWave(0.2, 0.25, 10, 2);

		expect(findTransitions(flicker, 0.1, 0.8)).toEqual([]);
	});

	it("ignores changes between two states that are both brighter than the darker limit", () => {
		const bright = squareWave(0.85, 1, 10, 1);

		expect(findTransitions(bright, 0.1, 0.8)).toEqual([]);
	});
});

describe("mostInOneSecond", () => {
	it("finds the busiest second", () => {
		expect(mostInOneSecond([0, 30, 100, 110, 120, 159], fps)).toBe(4);
	});
});

describe("largestChange", () => {
	it("measures the widest range within the span", () => {
		expect(largestChange([0, 0.1, 0.05, 0.3, 0.3], 2)).toBeCloseTo(0.25, 10);
	});
});

describe("analyseFlashes", () => {
	it("passes three flashes a second", () => {
		const result = analyseFlashes(readingsOf(squareWave(0, 0.5, 6, 3)), fps);

		expect(result.generalTransitions).toBe(6);
		expect(result.passes).toBe(true);
	});

	it("fails four flashes a second", () => {
		const result = analyseFlashes(readingsOf(squareWave(0, 0.5, 8, 3)), fps);

		expect(result.generalTransitions).toBe(8);
		expect(result.passes).toBe(false);
	});

	it("fails a saturated red flashing four times a second however dark it is", () => {
		const readings = squareWave(0, 30, 8, 2).map((red) => ({ luminance: Float64Array.of(0), red: Float64Array.of(red) }));

		expect(analyseFlashes(readings, fps).passes).toBe(false);
	});
});
