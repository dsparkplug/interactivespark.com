import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { flatGround } from "../../test/ground";
import type { ExperienceConfig } from "../config/schema";
import { TrailBuffer } from "./TrailBuffer";

const config: ExperienceConfig = defaultConfig;
const flat = flatGround();

describe("TrailBuffer", () => {
	const settings = config.trail;

	it("lays points only after the spark has moved the minimum spacing", () => {
		const trail = new TrailBuffer(settings.maxPoints);

		trail.update({ position: { x: 0, y: 1, z: 0 }, energy: 1, time: 0, ground: flat }, settings);
		trail.update({ position: { x: settings.minSpacing / 2, y: 1, z: 0 }, energy: 1, time: 0.01, ground: flat }, settings);
		trail.update({ position: { x: settings.minSpacing * 2, y: 1, z: 0 }, energy: 1, time: 0.02, ground: flat }, settings);

		expect(trail.size).toBe(2);
	});

	it("expires points older than the lifetime and never exceeds capacity", () => {
		const trail = new TrailBuffer(settings.maxPoints);

		for (let i = 0; i < settings.maxPoints * 3; i++)
			trail.update({ position: { x: i, y: 1, z: 0 }, energy: 1, time: i * 0.001, ground: flat }, settings);
		const full = trail.size;
		trail.update({ position: { x: 99999, y: 1, z: 0 }, energy: 1, time: 100, ground: flat }, settings);

		expect(full).toBe(settings.maxPoints);
		expect(trail.size).toBe(1);
	});

	it("keeps its newest points when a quality step changes the maximum", () => {
		const trail = new TrailBuffer(settings.maxPoints);
		const lay = (i: number, maxPoints: number): void => trail.update(
			{ position: { x: i, y: 1, z: 0 }, energy: 1, time: i * 0.001, ground: flat },
			{ ...settings, maxPoints },
		);
		for (let i = 0; i < 10; i++)
			lay(i, settings.maxPoints);

		lay(10, 4);
		const afterLowering = [0, 1, 2, 3].map((index) => trail.get(index).x);
		lay(11, settings.maxPoints * 2);

		expect(afterLowering).toEqual([7, 8, 9, 10]);
		expect(trail.size).toBe(5);
		expect(trail.get(4).x).toBe(11);
	});
});
