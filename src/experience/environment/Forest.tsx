import { type ReactNode, useEffect, useMemo, useState } from "react";
import { BoxGeometry, type BufferGeometry, CircleGeometry, PlaneGeometry } from "three/webgpu";
import { SetupWarning } from "@/types/SetupWarning";
import { useConfigSelector } from "../config/useConfigSelector";
import { BarkMaterial } from "../materials/BarkMaterial";
import { createScribbleTexture } from "../materials/createScribbleTexture";
import { FoliageMaterial, type FoliageStyle } from "../materials/FoliageMaterial";
import { composeGrassTuft, composeGumLeaves } from "../materials/foliageTextures";
import { FungusMaterial } from "../materials/FungusMaterial";
import { FungusPoolMaterial } from "../materials/FungusPoolMaterial";
import { createGrassTexture, createLeafTexture } from "../materials/proceduralTextures";
import { RockMaterial } from "../materials/RockMaterial";
import { SignMaterial } from "../materials/SignMaterial";
import { StumpTopMaterial } from "../materials/StumpTopMaterial";
import { WoodMaterial } from "../materials/WoodMaterial";
import { createRockShape, rockFormCount } from "../procedural/rockForms";
import { subSeed } from "../procedural/seededRandom";
import { markersPerChunk, timberCapacity, treadRockCapacity } from "../procedural/trailFeatures";
import { treeForms } from "../procedural/treeForms";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { ModelName } from "../types/Assets";
import { CardAnchor } from "../types/CardAnchor";
import type { ForestChunk } from "../types/ForestChunk";
import { SignShape } from "../types/SignShape";
import { ChunkLayer } from "./ChunkLayer";
import { loadForestTextures } from "./forestTextures";
import {
	createArrowGeometry,
	createCrossedCardsGeometry,
	createFungusGeometry,
	createFungusPoolGeometry,
	createRockGeometry,
	createRootGeometry,
	createStubGeometry,
	createStumpGeometry,
	createStumpTopGeometry,
	createTrunkGeometry,
	stubForms,
} from "./geometry";
import {
	canopySway,
	stubBark,
	stubFormOf,
	stubsOf,
	stumpBark,
	treeBark,
	writeCanopy,
	writeFungus,
	writeFungusPool,
	writeGrass,
	writeMushroom,
	writeRock,
	writeRoot,
	writeSign,
	writeStub,
	writeStump,
	writeTimber,
	writeTree,
} from "./instanceWriters";
import { type MushroomModel, mushroomModel } from "./mushroomModel";

// How many times narrower than a bark photo each tile of scribbles is.
const scribbleTileShare = 2;
const rockForms = Array.from({ length: rockFormCount }, (_, form) => form);
const selectCanopy = (chunk: ForestChunk) => chunk.canopy;
const selectGrass = (chunk: ForestChunk) => chunk.grass;
const selectFungi = (chunk: ForestChunk) => chunk.fungi;
const selectFungusPools = (chunk: ForestChunk) => chunk.fungusPools;
const selectMushrooms = (chunk: ForestChunk) => chunk.mushrooms;
const selectStumps = (chunk: ForestChunk) => chunk.stumps;
const selectRoots = (chunk: ForestChunk) => chunk.roots;
const selectTimber = (chunk: ForestChunk) => chunk.timber;
const selectMarkerPosts = (chunk: ForestChunk) => chunk.markerPosts;
// Leaves sway less, and more slowly, than the grass in the same wind.
const leafStyle: FoliageStyle = {
	tint: "foliage",
	anchor: CardAnchor.Top,
	windStrength: (config) => config.trees.leafFlutter,
	windSpeed: (config) => config.trees.leafFlutterSpeed,
};
const grassStyle: FoliageStyle = { tint: "grass", anchor: CardAnchor.Base };
const rootRoughness = 0.85;
const timberRoughness = 0.9;
// The root geometry is modelled at its true thickness, while a unit timber box stands for one about 10 cm across.
const rootAcrossScale = 1;
const timberAcrossScale = 0.1;
const discSegments = 24;
const signGeometries: Record<SignShape, () => BufferGeometry> = {
	[SignShape.Plate]: () => new BoxGeometry(1, 1, 1),
	[SignShape.Disc]: () => new CircleGeometry(0.5, discSegments),
	[SignShape.Square]: () => new PlaneGeometry(1, 1),
	[SignShape.Arrow]: createArrowGeometry,
};

// Trees and their dead stubs, canopy, rocks, grass, fungi and the trail's roots and timber for every active chunk,
// each drawn as one instanced mesh per shape. The mushrooms appear once their model has loaded.
export function Forest(): ReactNode {
	const { simulation, config, sparkField, assets, loadingWork } = useExperience();
	const treesPerChunk = useConfigSelector(config, (current) => current.trees.perChunk);
	const perchesPerChunk = useConfigSelector(config, (current) => current.trees.perChunk * current.discoveries.perchesPerTree);
	const canopyPerChunk = useConfigSelector(config, (current) => current.trees.perChunk * current.trees.canopyClusters);
	const stumpsPerChunk = useConfigSelector(config, (current) => current.stumps.perChunk);
	const rocksPerChunk = useConfigSelector(config, (current) => current.rocks.perChunk + treadRockCapacity(current.singletrack));
	const rootsPerChunk = useConfigSelector(config, (current) => current.singletrack.rootsPerChunk);
	// The boardwalks' length and spacing are Restart settings, so they are read once.
	const boardwalks = useMemo(() => config.current.singletrack, [config]);
	const chunkLength = useConfigSelector(config, (current) => current.chunks.length);
	const timberPerChunk = timberCapacity(boardwalks, chunkLength);
	const grassPerChunk = useConfigSelector(config, (current) => current.grass.perChunk);
	// Ghost fungus clusters grow on trees and stumps alike.
	const fungusClustersPerChunk = useConfigSelector(config, (current) => current.trees.perChunk + current.stumps.perChunk);
	const fungiPerChunk = useConfigSelector(
		config,
		(current) => (current.trees.perChunk + current.stumps.perChunk) * current.ambient.fungusPerClusterMax,
	);
	const mushroomsPerChunk = useConfigSelector(config, (current) => current.trees.perChunk * current.mushrooms.perGroupMax);
	const [mushroom, setMushroom] = useState<MushroomModel | null>(null);

	const bark = useMemo(() => new BarkMaterial(sparkField, sparkField.treeTorchShare), [sparkField]);
	const leaves = useMemo(
		() => new FoliageMaterial(createLeafTexture(subSeed(simulation.seed, "leaf texture")), sparkField, leafStyle, sparkField.treeTorchShare),
		[simulation, sparkField],
	);
	const grass = useMemo(
		() => new FoliageMaterial(createGrassTexture(subSeed(simulation.seed, "grass texture")), sparkField, grassStyle),
		[simulation, sparkField],
	);
	const rock = useMemo(() => new RockMaterial(sparkField.rockTorchShare), [sparkField]);
	const fungus = useMemo(() => new FungusMaterial(sparkField, sparkField.fungusTorchShare), [sparkField]);
	const fungusPool = useMemo(() => new FungusPoolMaterial(fungus), [fungus]);
	// A stump's sawn top takes the same share of the torch as its bark, which is the trunks' bark material.
	const stumpTop = useMemo(() => new StumpTopMaterial(sparkField.treeTorchShare), [sparkField]);
	const root = useMemo(() => new WoodMaterial("root", rootRoughness, rootAcrossScale), []);
	const timber = useMemo(() => new WoodMaterial("timber", timberRoughness, timberAcrossScale), []);
	const markerPost = useMemo(
		() => new WoodMaterial("timber", timberRoughness, timberAcrossScale, sparkField.markerPostTorchShare),
		[sparkField],
	);
	const rootGeometry = useMemo(() => createRootGeometry(), []);
	const stubLayers = useMemo(() => stubForms.map((twigs, form) => ({
		geometry: createStubGeometry(twigs),
		select: (chunk: ForestChunk) => stubsOf(chunk).filter(({ perch }) => stubFormOf(perch, stubForms.length) === form),
	})), []);
	const timberGeometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
	const sign = useMemo(() => new SignMaterial(sparkField), [sparkField]);
	const signLayers = useMemo(() => Object.values(SignShape).map((shape) => ({
		shape,
		geometry: signGeometries[shape](),
		select: (chunk: ForestChunk) => chunk.signs.filter((piece) => piece.shape === shape),
	})), []);
	const fungusGeometry = useMemo(() => createFungusGeometry(), []);
	const fungusPoolGeometry = useMemo(() => createFungusPoolGeometry(), []);
	const stumpGeometry = useMemo(() => createStumpGeometry(), []);
	const stumpTopGeometry = useMemo(() => createStumpTopGeometry(), []);
	const trunkLayers = useMemo(() => treeForms.map((form, index) => ({
		geometry: createTrunkGeometry(form),
		select: (chunk: ForestChunk) => chunk.trees.filter((tree) => tree.form === index),
	})), []);
	const rockLayers = useMemo(() => rockForms.map((form) => ({
		geometry: createRockGeometry(createRockShape(simulation.seed, form)),
		select: (chunk: ForestChunk) => chunk.rocks.filter((item) => item.form === form),
	})), [simulation]);
	const canopyGeometry = useMemo(() => createCrossedCardsGeometry(CardAnchor.Top), []);
	const grassGeometry = useMemo(() => createCrossedCardsGeometry(CardAnchor.Base), []);

	useEffect(() => () => {
		bark.dispose();
		leaves.dispose();
		grass.dispose();
		rock.dispose();
		fungus.dispose();
		fungusPool.dispose();
		stumpTop.dispose();
		root.dispose();
		timber.dispose();
		markerPost.dispose();
		sign.dispose();
	}, [bark, leaves, grass, rock, fungus, fungusPool, stumpTop, root, timber, markerPost, sign]);

	useEffect(() => () => {
		for (const layer of [...trunkLayers, ...stubLayers, ...rockLayers, ...signLayers])
			layer.geometry.dispose();
		canopyGeometry.dispose();
		grassGeometry.dispose();
		fungusGeometry.dispose();
		fungusPoolGeometry.dispose();
		stumpGeometry.dispose();
		stumpTopGeometry.dispose();
		rootGeometry.dispose();
		timberGeometry.dispose();
	}, [
		trunkLayers,
		stubLayers,
		rockLayers,
		signLayers,
		canopyGeometry,
		grassGeometry,
		fungusGeometry,
		fungusPoolGeometry,
		stumpGeometry,
		stumpTopGeometry,
		rootGeometry,
		timberGeometry,
	]);

	useEffect(() => {
		let cancelled = false;
		void assets.model(ModelName.VermilionGrisette).then((gltf) => {
			if (!cancelled)
				setMushroom(mushroomModel(gltf, sparkField.mushroomTorchShare));
		}).catch((error: unknown) => console.warn(`${SetupWarning.FailedToLoad} the mushroom model; the forest goes without.`, error));
		return () => {
			cancelled = true;
		};
	}, [assets, sparkField]);

	useEffect(() => () => {
		mushroom?.geometry.dispose();
		mushroom?.material.dispose();
	}, [mushroom]);

	useEffect(() => {
		if (!config.current.textures.enabled)
			return;

		const { earlyWidth, doubledWidth } = config.current.scribbles;
		const tileSize = assets.textureSize / scribbleTileShare;
		const load = loadForestTextures(
			assets,
			{
				applyBark: (smooth, rough, scribbles) => bark.applyTextures(smooth, rough, scribbles),
				applySandstone: (textures) => rock.applyTextures(textures),
				applyBlades: (blades) => {
					grass.replaceMap(composeGrassTuft(blades, subSeed(simulation.seed, "grass tuft")));
					leaves.replaceMap(composeGumLeaves(blades, subSeed(simulation.seed, "gum leaves")));
				},
			},
			(isCancelled) => createScribbleTexture(
				subSeed(simulation.seed, "scribbles"),
				tileSize,
				{ early: earlyWidth, doubled: doubledWidth },
				isCancelled,
			),
		);
		const stopWaiting = loadingWork.add(load.pending);
		return () => {
			load.cancel();
			stopWaiting();
		};
	}, [assets, bark, rock, grass, leaves, simulation, config, loadingWork]);

	useSafeFrame(() => {
		const current = config.current;
		bark.sync(current);
		leaves.sync(current);
		grass.sync(current);
		rock.sync(current);
		fungus.sync(current);
		fungusPool.sync(current);
		stumpTop.sync(current);
		root.sync(current);
		timber.sync(current);
		markerPost.sync(current);
		mushroom?.material.sync(current);
		sign.sync(current);
	});

	return (
		<>
			{trunkLayers.map((layer, form) => (
				<ChunkLayer
					key={`trunk-${form}`}
					geometry={layer.geometry}
					material={bark}
					perSlot={treesPerChunk}
					select={layer.select}
					write={writeTree}
					extra={treeBark}
				/>
			))}
			{rockLayers.map((layer, form) => (
				<ChunkLayer
					key={`rock-${form}`}
					geometry={layer.geometry}
					material={rock}
					perSlot={rocksPerChunk}
					select={layer.select}
					write={writeRock}
				/>
			))}
			<ChunkLayer
				geometry={canopyGeometry}
				material={leaves}
				perSlot={canopyPerChunk}
				select={selectCanopy}
				write={writeCanopy}
				extra={canopySway}
			/>
			<ChunkLayer
				geometry={stumpGeometry}
				material={bark}
				perSlot={stumpsPerChunk}
				select={selectStumps}
				write={writeStump}
				extra={stumpBark}
			/>
			<ChunkLayer geometry={stumpTopGeometry} material={stumpTop} perSlot={stumpsPerChunk} select={selectStumps} write={writeStump} />
			<ChunkLayer geometry={grassGeometry} material={grass} perSlot={grassPerChunk} select={selectGrass} write={writeGrass} />
			<ChunkLayer geometry={fungusGeometry} material={fungus} perSlot={fungiPerChunk} select={selectFungi} write={writeFungus} />
			<ChunkLayer
				geometry={fungusPoolGeometry}
				material={fungusPool}
				perSlot={fungusClustersPerChunk}
				select={selectFungusPools}
				write={writeFungusPool}
			/>
			{mushroom && (
				<ChunkLayer
					geometry={mushroom.geometry}
					material={mushroom.material}
					perSlot={mushroomsPerChunk}
					select={selectMushrooms}
					write={writeMushroom}
				/>
			)}
			<ChunkLayer geometry={rootGeometry} material={root} perSlot={rootsPerChunk} select={selectRoots} write={writeRoot} />
			{stubLayers.map((layer, form) => (
				<ChunkLayer
					key={`stub-${form}`}
					geometry={layer.geometry}
					material={bark}
					perSlot={perchesPerChunk}
					select={layer.select}
					write={writeStub}
					extra={stubBark}
				/>
			))}
			<ChunkLayer geometry={timberGeometry} material={timber} perSlot={timberPerChunk} select={selectTimber} write={writeTimber} />
			<ChunkLayer
				geometry={timberGeometry}
				material={markerPost}
				perSlot={markersPerChunk}
				select={selectMarkerPosts}
				write={writeTimber}
			/>
			{signLayers.map((layer) => (
				<ChunkLayer
					key={`sign-${layer.shape}`}
					geometry={layer.geometry}
					material={sign}
					perSlot={markersPerChunk}
					select={layer.select}
					write={writeSign}
				/>
			))}
		</>
	);
}
