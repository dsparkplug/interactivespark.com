import { type ReactNode, useEffect, useMemo, useState } from "react";
import type { Texture } from "three/webgpu";
import { SetupWarning } from "@/types/SetupWarning";
import { useConfigSelector } from "../config/useConfigSelector";
import { PlantMaterial } from "../materials/PlantMaterial";
import { PlantStemMaterial } from "../materials/PlantStemMaterial";
import { plantCapacity } from "../procedural/plants";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { CardAnchor } from "../types/CardAnchor";
import type { ForestChunk } from "../types/ForestChunk";
import { PlantLayer } from "../types/Plants";
import { ChunkLayer } from "./ChunkLayer";
import { createCrossedCardsGeometry } from "./geometry";
import { createFrondGeometry, createPlantStemGeometry, createSprayGeometry } from "./plantGeometry";
import {
	clumpPiece,
	frondPiece,
	plantStemSway,
	sprayPiece,
	writeClump,
	writeFrond,
	writePlantStem,
	writeSpray,
} from "./plantWriters";

const selectClumps = (chunk: ForestChunk) => chunk.plants.clumps;
const selectFronds = (chunk: ForestChunk) => chunk.plants.fronds;
const selectSprays = (chunk: ForestChunk) => chunk.plants.sprays;
const selectStems = (chunk: ForestChunk) => chunk.plants.stems;

// The native plants, which appear once their atlas has loaded.
export function NativePlants(): ReactNode {
	const { assets, simulation } = useExperience();
	const [atlas, setAtlas] = useState<Texture | null>(null);

	useEffect(() => {
		let cancelled = false;
		void assets.plants().then((texture) => {
			if (!cancelled)
				setAtlas(texture);
		}).catch((error: unknown) => {
			console.warn(`${SetupWarning.FailedToLoad} the native plants; the forest goes without.`, error);
			if (!cancelled)
				simulation.discoveries.setPlantsShown(false);
		});
		return () => {
			cancelled = true;
		};
	}, [assets, simulation]);

	return atlas && <PlantLayers atlas={atlas} />;
}

interface PlantLayersProps {
	atlas: Texture;
}

function PlantLayers({ atlas }: PlantLayersProps): ReactNode {
	const { config, sparkField } = useExperience();
	const clumpsPerChunk = useConfigSelector(config, (current) => plantCapacity(PlantLayer.Clumps, current.plants));
	const frondsPerChunk = useConfigSelector(config, (current) => plantCapacity(PlantLayer.Fronds, current.plants));
	const spraysPerChunk = useConfigSelector(config, (current) => plantCapacity(PlantLayer.Sprays, current.plants));
	const stemsPerChunk = useConfigSelector(config, (current) => plantCapacity(PlantLayer.Stems, current.plants));
	const material = useMemo(() => new PlantMaterial(atlas, sparkField), [atlas, sparkField]);
	const stemMaterial = useMemo(() => new PlantStemMaterial(sparkField), [sparkField]);
	const clumpGeometry = useMemo(() => createCrossedCardsGeometry(CardAnchor.Base), []);
	const frondGeometry = useMemo(() => createFrondGeometry(), []);
	const sprayGeometry = useMemo(() => createSprayGeometry(), []);
	const stemGeometry = useMemo(() => createPlantStemGeometry(), []);

	useEffect(() => () => {
		material.dispose();
		stemMaterial.dispose();
	}, [material, stemMaterial]);

	useEffect(() => () => {
		clumpGeometry.dispose();
		frondGeometry.dispose();
		sprayGeometry.dispose();
		stemGeometry.dispose();
	}, [clumpGeometry, frondGeometry, sprayGeometry, stemGeometry]);

	useSafeFrame(() => {
		material.sync(config.current);
		stemMaterial.sync(config.current);
	});

	return (
		<>
			<ChunkLayer
				geometry={clumpGeometry}
				material={material}
				perSlot={clumpsPerChunk}
				select={selectClumps}
				write={writeClump}
				extra={clumpPiece}
			/>
			<ChunkLayer
				geometry={frondGeometry}
				material={material}
				perSlot={frondsPerChunk}
				select={selectFronds}
				write={writeFrond}
				extra={frondPiece}
			/>
			<ChunkLayer
				geometry={sprayGeometry}
				material={material}
				perSlot={spraysPerChunk}
				select={selectSprays}
				write={writeSpray}
				extra={sprayPiece}
			/>
			<ChunkLayer
				geometry={stemGeometry}
				material={stemMaterial}
				perSlot={stemsPerChunk}
				select={selectStems}
				write={writePlantStem}
				extra={plantStemSway}
			/>
		</>
	);
}
