import type { ForestChunk } from "./ForestChunk";

// Where an instanced layer reads the forest's chunks from: a fixed set of slots, each holding a chunk or nothing, and
// a version that changes whenever a slot's chunk does.
export interface ChunkSource {
	readonly slotCount: number;
	chunkAt(slot: number): ForestChunk | null;
	versionAt(slot: number): number;
}
