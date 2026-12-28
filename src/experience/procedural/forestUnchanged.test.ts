import { describe, expect, it } from "vitest";
import { eagerConfig, withConfig } from "../../test/configs";
import { testGround } from "../../test/ground";
import { travelThenPause } from "../../test/guideSpark";
import { slowTestTimeout } from "../../test/timeouts";
import presets from "../config/presets.json";
import { Simulation } from "../simulation/Simulation";
import type { ForestChunk } from "../types/ForestChunk";
import { type BareChunks, generateChunk } from "./forestChunk";
import { subSeed } from "./seededRandom";

// What each seed gave before there were any native plants. The plants fit in around everything else, so these change
// only when something other than the plants is meant to change.
const chunkHashes: Record<string, string> = {
	"1 high": "86d058c0",
	"1 medium": "fe62e16f",
	"1 low": "a7b47136",
	"7 high": "6d537ea2",
	"7 medium": "a4673be9",
	"7 low": "aeafa647",
	"42 high": "f3edc30e",
	"42 medium": "cb01ee4c",
	"42 low": "bcfb8b69",
};
const discoveryHashes: Record<number, string> = {
	1: "f45cb16",
	7: "7266c18e",
	42: "1b7de1b5",
};

const seeds = [1, 7, 42];
const levels = ["high", "medium", "low"] as const;
const chunksChecked = 6;

// Rounded, so that only a real change counts.
function hash(value: unknown): string {
	const text = JSON.stringify(value, (_key, part: unknown) => typeof part === "number" ? Number(part.toFixed(6)) : part);
	return subSeed(0, text).toString(16);
}

// The tufts that plants avoid are only for placing plants. Those that are drawn are in the chunk's grass.
function withoutPlants(chunk: ForestChunk): unknown {
	return Object.fromEntries(Object.entries(chunk).filter(([key]) => key !== "plants" && key !== "plantTufts"));
}

describe("What a seed gives besides its native plants", () => {
	it.each(seeds.flatMap((seed) => levels.map((level) => [seed, level] as const)))(
		"stays the same in the chunks of seed %i at %s quality",
		(seed, level) => {
			const config = withConfig(presets.quality[level]);
			const ground = testGround(seed, config);

			const bareChunks: BareChunks = new Map();
			const chunks = Array.from({ length: chunksChecked }, (_, index) => generateChunk(index, seed, ground, config, bareChunks));

			expect(hash(chunks.map(withoutPlants))).toBe(chunkHashes[`${seed} ${level}`]);
		},
		slowTestTimeout,
	);

	// A discovery is never placed behind a plant, so this is the only thing the plants change, and without them it is the
	// same as ever.
	it.each(seeds)("stays the same without the plants in the discoveries chosen for seed %i, and where they are", (seed) => {
		const simulation = new Simulation(seed, () => eagerConfig);
		const seen = new Map<number, unknown>();
		const record = (): void => {
			const { active } = simulation.discoveries;
			if (active && !seen.has(active.id))
				seen.set(active.id, [active.type, active.x, active.y, active.z, active.facing, active.scale]);
		};

		for (let pause = 0; pause < 5; pause++)
			travelThenPause(simulation, 4, 5, record);

		expect(seen.size).toBeGreaterThan(2);
		expect(hash([...seen.values()])).toBe(discoveryHashes[seed]);
	}, slowTestTimeout);
});
