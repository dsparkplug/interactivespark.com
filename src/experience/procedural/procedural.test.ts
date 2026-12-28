import { describe, expect, it } from "vitest";
import { experienceConfigSchema, settingRegistry } from "../config/schema";
import { createNoise1D, createNoise2D, fbm2D } from "./noise";
import { hash3, hashSeed, SeededRandom } from "./seededRandom";
import { TerrainField } from "./TerrainField";
import { TrailCurve, type TrailSample, windingReach } from "./TrailCurve";

const trailSettings = { windingAmount: 0.9, windingFrequency: 0.015, sampleSpacing: 0.5 };

function sampleTrail(curve: TrailCurve, distance: number): TrailSample {
	return curve.sample(distance, { x: 0, z: 0, heading: 0 });
}

describe("SeededRandom", () => {
	it("produces the same sequence for the same seed", () => {
		const a = new SeededRandom(1234);
		const b = new SeededRandom(1234);

		const first = Array.from({ length: 5 }, () => a.next());
		const second = Array.from({ length: 5 }, () => b.next());

		expect(first).toEqual(second);
	});

	it("keeps values within 0 inclusive to 1 exclusive", () => {
		const random = new SeededRandom(7);

		for (let i = 0; i < 1000; i++) {
			const value = random.next();
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThan(1);
		}
	});

	it("gives forked streams that are independent of each other and of the parent", () => {
		const root = new SeededRandom(99);

		const trees = root.fork("trees").next();
		const rocks = root.fork("rocks").next();

		expect(trees).not.toBe(rocks);
		expect(root.fork("trees").next()).toBe(trees);
	});

	it("picks every item of a list in time", () => {
		const random = new SeededRandom(3);
		const picked = new Set<string>();

		for (let i = 0; i < 200; i++)
			picked.add(random.pick(["a", "b", "c"]));

		expect([...picked].sort()).toEqual(["a", "b", "c"]);
	});

	it("gives the same values as range when there is no bias, and gathers them towards the minimum when there is", () => {
		const plain = new SeededRandom(5);
		const level = new SeededRandom(5);
		const biased = new SeededRandom(5);

		const ranged = Array.from({ length: 200 }, () => plain.range(2, 10));
		const unbiased = Array.from({ length: 200 }, () => level.towardsMin(2, 10, 0));
		const gathered = Array.from({ length: 200 }, () => biased.towardsMin(2, 10, 1.2));

		expect(unbiased).toEqual(ranged);
		expect(Math.min(...gathered)).toBeGreaterThanOrEqual(2);
		expect(Math.max(...gathered)).toBeLessThan(10);
		expect(gathered.filter((value) => value < 4).length).toBeGreaterThan(ranged.filter((value) => value < 4).length * 2);
	});

	it("refuses to pick from an empty list", () => {
		const random = new SeededRandom(3);

		expect(() => random.pick([])).toThrow(RangeError);
	});
});

describe("hashSeed", () => {
	it("keeps the values every seeded forest was generated from", () => {
		const values = [
			hashSeed(0, 0, 0),
			hashSeed(12345, -7, 3),
			hashSeed(4294967295, 1000000, -1),
			hashSeed(7, 2.9, -2.9),
			hashSeed(99, 12),
			hashSeed(5, 6, 7, 8),
		];

		expect(values).toEqual([3669754639, 2102008095, 3647669004, 4166855747, 818452689, 2337417499]);
	});

	it("gives the same value as hash3 for any three values", () => {
		const random = new SeededRandom(17);
		let differing = 0;

		for (let i = 0; i < 10000; i++) {
			const seed = Math.floor(random.next() * 4294967296);
			const a = Math.floor(random.range(-1e6, 1e6));
			const b = random.range(-1e4, 1e4);
			if (hash3(seed, a, b) !== hashSeed(seed, a, b))
				differing++;
		}

		expect(differing).toBe(0);
	});
});

describe("noise", () => {
	it("stays within -1 to 1 and is deterministic", () => {
		const noise = createNoise2D(5);
		const again = createNoise2D(5);

		for (let i = 0; i < 200; i++) {
			const value = noise(i * 0.37, i * -0.21);
			expect(Math.abs(value)).toBeLessThanOrEqual(1);
			expect(again(i * 0.37, i * -0.21)).toBe(value);
		}
	});

	it("is continuous, so nearby inputs give nearby outputs", () => {
		const noise = createNoise1D(11);

		for (let x = 0; x < 10; x += 0.1)
			expect(Math.abs(noise(x + 0.001) - noise(x))).toBeLessThan(0.01);
	});

	it("keeps fractal noise within -1 to 1", () => {
		const noise = createNoise2D(3);

		for (let i = 0; i < 200; i++)
			expect(Math.abs(fbm2D(noise, i * 0.13, i * 0.29, 4))).toBeLessThanOrEqual(1);
	});
});

describe("TrailCurve", () => {
	it("starts at the origin heading roughly down -Z", () => {
		const start = sampleTrail(new TrailCurve(1, trailSettings), 0);

		expect(start.x).toBe(0);
		expect(start.z).toBe(0);
		expect(Math.abs(start.heading)).toBeLessThanOrEqual(trailSettings.windingAmount);
	});

	it("advances by close to the travelled distance", () => {
		const curve = new TrailCurve(1, trailSettings);

		const a = sampleTrail(curve, 100);
		const b = sampleTrail(curve, 101);

		expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(1, 1);
	});

	it("generates the same trail for the same seed regardless of sampling order", () => {
		const forwards = new TrailCurve(42, trailSettings);
		const jumped = new TrailCurve(42, trailSettings);

		for (let d = 0; d <= 300; d += 7)
			sampleTrail(forwards, d);

		expect(sampleTrail(jumped, 300)).toEqual(sampleTrail(forwards, 300));
	});

	it("generates different trails for different seeds", () => {
		const a = sampleTrail(new TrailCurve(1, trailSettings), 300);
		const b = sampleTrail(new TrailCurve(2, trailSettings), 300);

		expect(a).not.toEqual(b);
	});

	// Nothing in the forest keeps further than this from the trail, or from something else, as a rule.
	const nearby = 14;

	it.each([0.02, 0.07, 0.2])("winds back near itself only within the winding reach at the most winding, bending at %f", (windingFrequency) => {
		const windingAmount = settingRegistry.get(experienceConfigSchema.shape.terrain.shape.windingAmount)?.max ?? Number.NaN;
		const meetings: number[] = [];

		for (let seed = 1; seed <= 10; seed++) {
			const curve = new TrailCurve(seed, { ...trailSettings, windingAmount, windingFrequency });
			const points = Array.from({ length: 1000 }, (_, distance) => sampleTrail(curve, distance));
			for (const [distance, { x, z }] of points.entries()) {
				const later = points.slice(distance + windingReach, distance + 5 * windingReach);
				if (later.some((point) => Math.hypot(point.x - x, point.z - z) < nearby))
					meetings.push(distance);
			}
		}

		expect(meetings).toEqual([]);
	});
});

describe("TerrainField", () => {
	it("keeps heights within the configured amplitude", () => {
		const terrain = new TerrainField(8, { amplitude: 0.8, scale: 0.06, octaves: 3 });

		for (let i = 0; i < 500; i++)
			expect(Math.abs(terrain.heightAt(i * 1.7, i * -2.3))).toBeLessThanOrEqual(0.8);
	});
});
