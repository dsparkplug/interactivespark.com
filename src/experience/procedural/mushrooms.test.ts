import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import type { MushroomInstance } from "../types/ForestChunk";
import { barkRadius } from "./clearance";
import type { TrailCurve } from "./TrailCurve";
import { treeFormOf } from "./treeForms";

const config = defaultConfig;
const chunkCount = 20;
const trunkSeeds = 12;
const trunkChunks = 12;

function forest(): { trail: TrailCurve; trees: number; mushrooms: MushroomInstance[] } {
	const ground = testGround(3);
	const trail = ground.trail;
	let trees = 0;
	const mushrooms: MushroomInstance[] = [];
	for (let index = 0; index < chunkCount; index++) {
		const chunk = generateBareChunk(index, 9, ground, config);
		trees += chunk.trees.length;
		mushrooms.push(...chunk.mushrooms);
	}
	return { trail, trees, mushrooms };
}

describe("vermilion grisettes", () => {
	it("grow in groups around roughly the configured share of trees", () => {
		const { trees, mushrooms } = forest();

		const meanGroup = (config.mushrooms.perGroupMin + config.mushrooms.perGroupMax) / 2;
		const share = mushrooms.length / meanGroup / trees;

		expect(share).toBeGreaterThan(config.mushrooms.groupShare * 0.5);
		expect(share).toBeLessThan(config.mushrooms.groupShare * 1.5);
	});

	it("never grow closer to the trail than its clearance", () => {
		const { trail, mushrooms } = forest();
		const end = chunkCount * config.chunks.length;

		const nearest = Math.min(...mushrooms.map((mushroom) => trail.distanceTo(mushroom.x, mushroom.z, 0, end)));

		expect(nearest).toBeGreaterThanOrEqual(config.mushrooms.trailClearance);
	});

	it("never grow inside a trunk, their own tree's or a neighbour's, on any world seed", { timeout: slowTestTimeout }, () => {
		let checked = 0;
		let inside = 0;

		for (let worldSeed = 1; worldSeed <= trunkSeeds; worldSeed++) {
			const ground = testGround(worldSeed);
			const chunks = Array.from({ length: trunkChunks }, (_, index) => generateBareChunk(index, worldSeed, ground, config));
			const trees = chunks.flatMap((chunk) => chunk.trees);
			for (const mushroom of chunks.flatMap((chunk) => chunk.mushrooms)) {
				checked++;
				const insideBark = trees.some((tree) =>
					Math.hypot(mushroom.x - tree.x, mushroom.z - tree.z) < barkRadius(tree, treeFormOf(tree), 0));
				if (insideBark)
					inside++;
			}
		}

		expect(checked).toBeGreaterThan(0);
		expect(inside).toBe(0);
	});

	it("never grow inside a rock of their own chunk", () => {
		const ground = testGround(3);
		let checked = 0;
		let inside = 0;

		for (let index = 0; index < chunkCount; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			for (const mushroom of chunk.mushrooms) {
				checked++;
				if (chunk.rocks.some((rock) => Math.hypot(mushroom.x - rock.x, mushroom.z - rock.z) < rock.size))
					inside++;
			}
		}

		expect(checked).toBeGreaterThan(0);
		expect(inside).toBe(0);
	});

	it("stay within the configured height range", () => {
		const { mushrooms } = forest();

		const heights = mushrooms.map((mushroom) => mushroom.height);

		expect(Math.min(...heights)).toBeGreaterThanOrEqual(config.mushrooms.heightMin);
		expect(Math.max(...heights)).toBeLessThanOrEqual(config.mushrooms.heightMax);
	});
});
