import { describe, expect, it } from "vitest";
import { type Vec3, vec3 } from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import type { PlantSpray } from "../types/Plants";
import {
	frondPoint,
	growBracken,
	growClump,
	type GrownPlant,
	growSheOak,
	growShrub,
	imageHalfWidth,
	sheOakClearHeight,
	type ShrubStyle,
} from "./plantForms";
import { SeededRandom } from "./seededRandom";

const base = vec3(3, 2, -4);

function inside({ columns }: GrownPlant, point: Readonly<Vec3>): boolean {
	return columns.some(({ x, z, radius, low, high }) =>
		Math.hypot(point.x - x, point.z - z) <= radius + 1e-6 && point.y >= low - 1e-6 && point.y <= high + 1e-6);
}

// The corners and middle edges of a spray's card, whatever it is rolled to.
function sprayPoints(spray: Readonly<PlantSpray>): Vec3[] {
	const { yaw, pitch, roll, size, image } = spray;
	const along = vec3(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.sin(yaw));
	const side = vec3(Math.sin(yaw), 0, Math.cos(yaw));
	const up = vec3(-Math.sin(pitch) * Math.cos(yaw), Math.cos(pitch), Math.sin(pitch) * Math.sin(yaw));
	const halfWidth = imageHalfWidth(image) * size;
	return [0, 0.5, 1].flatMap((t) => [-1, 0, 1].map((edge) => {
		const across = edge * halfWidth * Math.cos(roll);
		const over = edge * halfWidth * Math.sin(roll);
		return vec3(
			spray.x + along.x * size * t + side.x * across + up.x * over,
			spray.y + along.y * size * t + side.y * across + up.y * over,
			spray.z + along.z * size * t + side.z * across + up.z * over,
		);
	}));
}

describe("A plant's columns", () => {
	const shrub = {
		flowers: PlantImage.SilverWattle,
		leaves: PlantImage.SilverWattleLeaves,
		stems: 4,
		spraysPerStem: 4,
		spraySize: 0.34,
		stemRadius: 0.006,
		spread: 0.2,
		sway: 0.05,
	};

	it("hold every spray of a shrub and a she-oak", () => {
		for (let seed = 0; seed < 20; seed++) {
			const random = new SeededRandom(seed);
			for (const plant of [growShrub(random, base, 3, shrub, true, 0.4), growSheOak(random, base, 5, 0.6)]) {
				for (const point of plant.sprays.flatMap(sprayPoints))
					expect(inside(plant, point)).toBe(true);
			}
		}
	});

	it("hold both ends of every stem", () => {
		const plant = growSheOak(new SeededRandom(4), base, 5, 0.6);

		for (const { x, y, z, yaw, pitch, length } of plant.stems) {
			const across = Math.cos(pitch) * length;
			const end = vec3(x + across * Math.cos(yaw), y + Math.sin(pitch) * length, z - across * Math.sin(yaw));

			expect(inside(plant, vec3(x, y, z))).toBe(true);
			expect(inside(plant, end)).toBe(true);
		}
	});

	it("hold the whole of every frond's midrib and the sides of its blade", () => {
		const local = vec3();
		for (let seed = 0; seed < 20; seed++) {
			const plant = growBracken(new SeededRandom(seed), base, 1, { min: 5, max: 7 }, 0.4);
			for (const frond of plant.fronds) {
				for (let t = 0.1; t <= 1; t += 0.05) {
					frondPoint(t, local);
					const x = frond.x + Math.cos(frond.yaw) * local.x * frond.reach;
					const z = frond.z - Math.sin(frond.yaw) * local.x * frond.reach;
					expect(inside(plant, vec3(x, frond.y + local.y * frond.height, z)), `t ${t}`).toBe(true);
				}
			}
		}
	});

	it("hold a clump's cards", () => {
		const plant = growClump(new SeededRandom(1), base, PlantImage.Lomandra, 0.7, 0.6);

		expect(inside(plant, vec3(base.x + imageHalfWidth(PlantImage.Lomandra) * 0.7, base.y + 0.6, base.z))).toBe(true);
	});
});

describe("How plants are built", () => {
	it("leaves a clear view under a she-oak's crown", () => {
		for (let seed = 0; seed < 20; seed++) {
			const plant = growSheOak(new SeededRandom(seed), base, 4, 0.6);
			const lowest = Math.min(...plant.sprays.flatMap(sprayPoints).map((point) => point.y));

			expect(plant.sprays.length).toBeGreaterThan(20);
			expect(lowest).toBeGreaterThan(base.y + sheOakClearHeight - 0.3);
		}
	});

	it("puts flowers only on the plants in flower, and leaves some of their sprays without", () => {
		const style: ShrubStyle = {
			flowers: PlantImage.TeaTree,
			leaves: PlantImage.TeaTreeLeaves,
			stems: 5,
			spraysPerStem: 2,
			spraySize: 0.48,
			stemRadius: 0.007,
			spread: 0.22,
			sway: 0.02,
		};
		const imagesWhen = (flowering: boolean): PlantImage[] => Array.from({ length: 10 }, (_, seed) =>
			growShrub(new SeededRandom(seed), base, 1.5, style, flowering, 0.3)).flatMap(({ sprays }) => sprays.map(({ image }) => image));

		const images = imagesWhen(true);

		expect(new Set(imagesWhen(false))).toEqual(new Set([PlantImage.TeaTreeLeaves]));
		expect(images).toContain(PlantImage.TeaTree);
		expect(images).toContain(PlantImage.TeaTreeLeaves);
	});

	it("joins each length of a stem to the next, and to its sway", () => {
		const { stems } = growSheOak(new SeededRandom(8), base, 5, 0.6);
		const [first, second] = stems;

		expect(first && second).toBeDefined();
		if (!first || !second)
			return;

		expect(first.x + Math.cos(first.pitch) * Math.cos(first.yaw) * first.length).toBeCloseTo(second.x, 6);
		expect(first.y + Math.sin(first.pitch) * first.length).toBeCloseTo(second.y, 6);
		expect(first.tipSway).toBe(second.sway.distance);
		expect(first.sway.phase).toBe(second.sway.phase);
	});
});
