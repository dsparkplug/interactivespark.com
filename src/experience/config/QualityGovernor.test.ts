import { describe, expect, it } from "vitest";
import { QualityLevel } from "../types/QualityLevel";
import { ConfigStore } from "./ConfigStore";
import defaults from "./experience.json";
import { QualityGovernor } from "./QualityGovernor";
import type { QualitySettings } from "./schema";

interface Run {
	governor: QualityGovernor;
	level: QualityLevel;
	settings: QualitySettings;
	seen: Set<QualityLevel>;
}

type FrameRates = Record<QualityLevel, number>;

// The frame rates and durations in these tests are chosen against these settings, not the shipped defaults.
const tested = {
	severeFps: 25,
	lowerFps: 45,
	upperFps: 58,
	sampleSeconds: 1,
	longestFrame: 0.1,
	headroomSeconds: 10,
	startSeconds: 1,
	settleSeconds: 1,
	retries: 0,
	minimumGain: 0.1,
};

function start(level: QualityLevel, overrides: Partial<QualitySettings> = {}): Run {
	const config = new ConfigStore({ defaults, quality: level, reducedMotion: false });
	const settings = { ...config.current.quality, ...tested, ...overrides };
	return { governor: new QualityGovernor(), level, settings, seen: new Set([level]) };
}

function play(run: Run, fps: number, seconds: number): QualityLevel {
	const frames = Math.round(fps * seconds);
	for (let frame = 0; frame < frames; frame++)
		run.level = run.governor.update(1 / fps, run.level, run.settings);
	return run.level;
}

// Plays a device whose frame rate depends on the level it runs at, as a real one does.
function playDevice(run: Run, rates: FrameRates, seconds: number): QualityLevel {
	for (let elapsed = 0; elapsed < seconds;) {
		const delta = 1 / rates[run.level];
		run.level = run.governor.update(delta, run.level, run.settings);
		run.seen.add(run.level);
		elapsed += delta;
	}
	return run.level;
}

function cappedAt(fps: number): FrameRates {
	return { [QualityLevel.Low]: fps, [QualityLevel.Medium]: fps, [QualityLevel.High]: fps };
}

describe("QualityGovernor", () => {
	it("steps down one level after a single sample below the lower bound", () => {
		const run = start(QualityLevel.High);

		const level = play(run, 40, 2.1);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("drops straight to Low when a sample is below the severe bound", () => {
		const run = start(QualityLevel.High);

		const level = play(run, 15, 2.1);

		expect(level).toBe(QualityLevel.Low);
	});

	it("does not measure until the start time after loading has passed", () => {
		const run = start(QualityLevel.High, { startSeconds: 3 });

		const level = play(run, 15, 2.9);

		expect(level).toBe(QualityLevel.High);
	});

	it("follows a change of the start time made while it waits", () => {
		const run = start(QualityLevel.High, { startSeconds: 5 });
		play(run, 15, 1);
		run.settings = { ...run.settings, startSeconds: 1 };

		const level = play(run, 15, 1.1);

		expect(level).toBe(QualityLevel.Low);
	});

	it("waits for the settle time after a step before measuring the new level", () => {
		const run = start(QualityLevel.High);
		play(run, 40, 2.1);

		const level = play(run, 40, 1.5);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("keeps stepping down a slow device while each step raises its frame rate but leaves it below the lower bound", () => {
		const run = start(QualityLevel.High);

		const level = playDevice(run, { [QualityLevel.High]: 30, [QualityLevel.Medium]: 38, [QualityLevel.Low]: 60 }, 6);

		expect(level).toBe(QualityLevel.Low);
	});

	it("returns a device whose frame rate a step down does not raise to the level it left, and stays there", () => {
		const run = start(QualityLevel.High);

		const level = playDevice(run, cappedAt(30), 600);

		expect(run.seen).toContain(QualityLevel.Medium);
		expect(run.seen).not.toContain(QualityLevel.Low);
		expect(level).toBe(QualityLevel.High);
	});

	it("keeps the last step down that raised the frame rate when the next one meets a cap", () => {
		const run = start(QualityLevel.High);

		const level = playDevice(run, { [QualityLevel.High]: 30, [QualityLevel.Medium]: 40, [QualityLevel.Low]: 40 }, 600);

		expect(run.seen).toContain(QualityLevel.Low);
		expect(level).toBe(QualityLevel.Medium);
	});

	it("still falls back from a level it stepped up to after finding a cap", () => {
		const run = start(QualityLevel.Medium);
		playDevice(run, cappedAt(30), 6);

		const level = playDevice(run, { [QualityLevel.High]: 40, [QualityLevel.Medium]: 60, [QualityLevel.Low]: 60 }, 15);

		expect(run.seen).toContain(QualityLevel.High);
		expect(level).toBe(QualityLevel.Medium);
	});

	it.each([0.5, 0.95, 2, 30])("keeps its level through one frame of %f seconds, such as a stall or a hidden tab", (seconds) => {
		const run = start(QualityLevel.High);
		play(run, 60, 1.5);

		run.level = run.governor.update(seconds, run.level, run.settings);
		const level = play(run, 60, 1.5);

		expect(level).toBe(QualityLevel.High);
	});

	it("keeps its level through a short stall every few seconds", () => {
		const run = start(QualityLevel.High);

		for (let stall = 0; stall < 8; stall++) {
			play(run, 60, 15);
			run.level = run.governor.update(0.4, run.level, run.settings);
		}

		expect(run.level).toBe(QualityLevel.High);
	});

	it("still steps down a device that takes more than a second for each frame", () => {
		const run = start(QualityLevel.High);

		const level = play(run, 1 / 1.1, 20);

		expect(level).toBe(QualityLevel.Low);
	});

	it("ignores a frame whose length is not a number", () => {
		const run = start(QualityLevel.High);
		play(run, 60, 1.5);

		run.level = run.governor.update(Number.NaN, run.level, run.settings);
		const level = play(run, 60, 1.5);

		expect(level).toBe(QualityLevel.High);
	});

	it("does not step up before the frame rate has stayed above the upper bound for the headroom time", () => {
		const run = start(QualityLevel.Low);

		const level = play(run, 60, 10);

		expect(level).toBe(QualityLevel.Low);
	});

	it("steps up once the frame rate has stayed above the upper bound for the headroom time", () => {
		const run = start(QualityLevel.Low);

		const level = play(run, 60, 12);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("starts the headroom time again after a sample below the upper bound", () => {
		const run = start(QualityLevel.Low);
		play(run, 60, 8);
		play(run, 50, 1);

		const level = play(run, 60, 5);

		expect(level).toBe(QualityLevel.Low);
	});

	it("never steps back up to a level it has stepped down from when no retries are allowed", () => {
		const run = start(QualityLevel.High);
		play(run, 40, 2.1);

		const level = play(run, 60, 60);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("tries a level it has stepped down from again as many times as the retries allow", () => {
		const run = start(QualityLevel.High, { retries: 1 });
		play(run, 40, 2.1);

		const level = play(run, 60, 12);

		expect(level).toBe(QualityLevel.High);
	});

	it("stops trying a level once it has failed more often than the retries allow", () => {
		const run = start(QualityLevel.High, { retries: 1 });
		play(run, 40, 2.1);
		play(run, 60, 12);
		play(run, 40, 2.1);

		const level = play(run, 60, 60);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("falls back only to the level it came from when a level it stepped up to is very slow", () => {
		const run = start(QualityLevel.High, { retries: 1 });
		play(run, 40, 2.1);
		play(run, 60, 12);

		const level = play(run, 15, 2.1);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("still steps up to a level it skipped on the way down", () => {
		const run = start(QualityLevel.High);
		play(run, 15, 2.1);

		const level = play(run, 60, 12);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("waits for the start time again when it starts again after a restart", () => {
		const run = start(QualityLevel.High);
		play(run, 40, 2.1);
		play(run, 40, 1.5);
		run.governor.startAgain();

		const level = play(run, 15, 0.9);

		expect(level).toBe(QualityLevel.Medium);
	});

	it("still never steps back up to a level it has stepped down from when it starts again after a restart", () => {
		const run = start(QualityLevel.High);
		play(run, 40, 2.1);
		run.governor.startAgain();

		const level = play(run, 60, 60);

		expect(level).toBe(QualityLevel.Medium);
	});
});
