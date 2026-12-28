import type { ExperienceConfig } from "../experience/config/schema";
import { generateChunk } from "../experience/procedural/forestChunk";
import type { GroundSurface } from "../experience/procedural/GroundSurface";
import type { ForestStream } from "../experience/simulation/ForestStream";
import type { ForestChunk } from "../experience/types/ForestChunk";
import { noPlants, withConfig } from "./configs";

// The chunks a forest stream holds, in slot order.
export function activeChunks(stream: ForestStream): ForestChunk[] {
	const chunks: ForestChunk[] = [];
	for (let slot = 0; slot < stream.slotCount; slot++) {
		const chunk = stream.chunkAt(slot);
		if (chunk)
			chunks.push(chunk);
	}
	return chunks;
}

// A generated chunk without its native plants, for a test of anything else in it (see noPlants in configs.ts).
export function generateBareChunk(index: number, worldSeed: number, ground: GroundSurface, config: ExperienceConfig): ForestChunk {
	return generateChunk(index, worldSeed, ground, withConfig(noPlants, config));
}

// A chunk with nothing in it, with any fields the test fills in.
export function emptyChunk(index: number, contents: Partial<ForestChunk> = {}): ForestChunk {
	return {
		index,
		seed: 0,
		start: 0,
		end: 0,
		trees: [],
		canopy: [],
		rocks: [],
		stumps: [],
		grass: [],
		plantTufts: [],
		anchors: [],
		fungi: [],
		fungusPools: [],
		mushrooms: [],
		roots: [],
		perches: [],
		timber: [],
		markerPosts: [],
		signs: [],
		plants: { clumps: [], fronds: [], sprays: [], stems: [], sites: [] },
		...contents,
	};
}
