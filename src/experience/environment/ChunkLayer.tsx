import { type ReactNode, useEffect, useMemo } from "react";
import type { BufferGeometry, Material } from "three/webgpu";
import { useConfigSelector } from "../config/useConfigSelector";
import { chunkSlotCount } from "../procedural/ChunkWindow";
import { useExperience } from "../scene/ExperienceContext";
import { useHighWaterMark } from "../scene/useHighWaterMark";
import { useNodeRenderer } from "../scene/useNodeRenderer";
import { useSafeFrame } from "../scene/useSafeFrame";
import { InstancedChunkLayer, type InstanceExtra, type InstanceWriter } from "../shared/InstancedChunkLayer";
import type { ForestChunk } from "../types/ForestChunk";

interface ChunkLayerProps<T> {
	geometry: BufferGeometry;
	material: Material;
	perSlot: number;
	select: (chunk: ForestChunk) => readonly T[];
	write: InstanceWriter<T>;
	extra?: InstanceExtra<T>;
}

// Renders one kind of forest item for every active chunk. The parent owns the geometry and material; this owns
// the instanced mesh and keeps it in step with the forest stream. Its capacity only grows, so a lower quality level
// draws fewer instances from the same mesh rather than building a new one.
export function ChunkLayer<T>({ geometry, material, perSlot, select, write, extra }: ChunkLayerProps<T>): ReactNode {
	const { simulation, config } = useExperience();
	const slotCount = useConfigSelector(config, (current) => chunkSlotCount(current.chunks));
	const capacity = useHighWaterMark(slotCount * perSlot);
	const storageMatrices = "isWebGPUBackend" in useNodeRenderer().backend;
	const layer = useMemo(
		() => new InstancedChunkLayer({ geometry, material, slotCount, capacity, select, write, storageMatrices, extra }),
		[geometry, material, slotCount, capacity, select, write, storageMatrices, extra],
	);

	useEffect(() => () => layer.dispose(), [layer]);

	useSafeFrame(() => layer.sync(simulation.forest));

	return <primitive object={layer.mesh} />;
}
