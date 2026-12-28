import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AssetLibrary } from "../../assets/AssetLibrary";
import { SeededRandom } from "../../procedural/seededRandom";
import { ModelDimension, ModelName, TextureSet, type TextureTriple } from "../../types/Assets";
import { DiscoveryType, Mirroring, ModelOrientation } from "../../types/Discovery";
import { createBiker } from "./biker";
import { createBogongMoths } from "./bogongMothsShelter";
import { createBurningAirman } from "./burningAirmanShelter";
import type { DiscoveryVisual, ModelContext } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";
import { createGramophone } from "./gramophone";
import { headTorch } from "./headTorch";
import {
	boobookIdle,
	crimsonRosellaIdle,
	echidnaIdle,
	emuIdle,
	frogmouthIdle,
	koalaIdle,
	lyrebirdIdle,
	possumIdle,
	redBellyBlackSnakeIdle,
	sugarGliderIdle,
} from "./idleMotions";
import { mountainBikeOptions } from "./mountainBike";
import { createOrbWeaver } from "./orbWeaver";
import { createShadowPassenger } from "./shadowPassengerShelter";
import { createTent } from "./tent";
import { redBellyBlackSnakeThreat } from "./threatSpecs";
import { createYowie } from "./yowieShelter";

enum ModelKind {
	Gltf = "gltf",
	Composite = "composite",
	Procedural = "procedural",
}

type ModelFactory = (seed: number, context: ModelContext) => DiscoveryVisual;

interface GltfEntry {
	model: ModelName;
	options: GltfModelOptions;
}

// How each discovery is drawn: one of several loaded GLBs, a composite built from loaded GLBs, or geometry built in
// code. A composite may also use photographic textures, which it receives as it is built, or undefined when they are
// off or failed to load.
type ModelSpec =
	| { kind: ModelKind.Gltf; variants: readonly [GltfEntry, ...GltfEntry[]] }
	| {
		kind: ModelKind.Composite;
		models: readonly [ModelName, ...ModelName[]];
		textures: readonly TextureSet[];
		create: ModelFactory;
	}
	| { kind: ModelKind.Procedural; create: ModelFactory };

type LoadedModels<T extends readonly ModelName[]> = { readonly [K in keyof T]: GLTF };
type LoadedTextures<T extends readonly TextureSet[]> = { readonly [K in keyof T]: TextureTriple | undefined };

function gltf(...variants: [GltfEntry, ...GltfEntry[]]): ModelSpec {
	return { kind: ModelKind.Gltf, variants };
}

// The models and textures arrive in the order they are listed, so create's parameters are typed by position.
function composite<const M extends readonly [ModelName, ...ModelName[]], const T extends readonly TextureSet[]>(
	models: M,
	textures: T,
	create: (loaded: LoadedModels<M>, textured: LoadedTextures<T>, seed: number, context: ModelContext) => DiscoveryVisual,
): ModelSpec {
	return {
		kind: ModelKind.Composite,
		models,
		textures,
		create: (seed, context) => {
			const loaded = models.map((name) => loadedModel(name, context.assets)) as unknown as LoadedModels<M>;
			const textured = textures.map((set) => context.assets.loadedTextureSet(set)) as unknown as LoadedTextures<T>;
			return create(loaded, textured, seed, context);
		},
	};
}

const models: Record<DiscoveryType, ModelSpec> = {
	[DiscoveryType.Kangaroo]: gltf({
		model: ModelName.Kangaroo,
		options: {
			size: 1.5,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Profile,
			yaw: Math.PI,
			eyes: { offset: [0.8, 1.28, 0], spacing: 0.08, colour: "#ff9a5a" },
		},
	}),
	[DiscoveryType.Wombat]: gltf({
		model: ModelName.Wombat,
		options: {
			size: 0.95,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Profile,
			yaw: Math.PI / 2,
			animation: "ArmatureAction",
			eyes: { bone: "skull_Armature", offset: [0.1797, -0.0017, 0], spacing: 0.07, colour: "#ff7a40" },
		},
	}),
	[DiscoveryType.Cockatoo]: gltf({
		model: ModelName.Cockatoo,
		options: {
			size: 0.45,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Profile,
			eyes: { offset: [0.1, 0.31, 0], spacing: 0.035, colour: "#ff8040" },
		},
	}),
	[DiscoveryType.Goanna]: gltf({
		model: ModelName.Goanna,
		options: {
			size: 1.7,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Profile,
			yaw: -Math.PI / 2,
			footing: 1.3,
			eyes: { offset: [0.8, 0.42, 0], spacing: 0.05, colour: "#ffc070" },
		},
	}),
	[DiscoveryType.Lyrebird]: gltf({
		model: ModelName.Lyrebird,
		options: {
			size: 0.9,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Profile,
			idle: lyrebirdIdle,
			eyes: { bone: "Head", offset: [0.0326, 0.0318, -0.0299], spacing: 0.04, colour: "#ff9a5a" },
		},
	}),
	[DiscoveryType.Possum]: gltf({
		model: ModelName.Possum,
		options: {
			size: 0.55,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Branch,
			yaw: Math.PI,
			footHeight: 0.49,
			idle: possumIdle,
			eyes: { bone: "Head", offset: [-0.0349, 0.0642, 0.0739], spacing: 0.05, colour: "#ff5a2a" },
		},
	}),
	[DiscoveryType.Koala]: gltf({
		model: ModelName.Koala,
		options: {
			size: 0.7,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Anchor,
			yaw: Math.PI,
			idle: koalaIdle,
			eyes: { bone: "Head", offset: [0.0676, -0.0666, -0.0868], spacing: 0.08, colour: "#ff6a3a" },
		},
	}),
	[DiscoveryType.Echidna]: gltf({
		model: ModelName.Echidna,
		options: {
			size: 0.42,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Profile,
			yaw: Math.PI * 0.75,
			idle: echidnaIdle,
			spines: { fur: 0.55, spine: "#e8d9b0" },
			eyes: { bone: "Head", offset: [0.0288, 0.0175, -0.0008], spacing: 0.03, colour: "#ff8a50" },
		},
	}),
	[DiscoveryType.SugarGlider]: gltf({
		model: ModelName.SugarGlider,
		options: {
			size: 0.36,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Anchor,
			yaw: Math.PI / 2 - 0.2,
			idle: sugarGliderIdle,
			eyes: { bone: "Head", offset: [0.0393, 0.0515, 0.0066], spacing: 0.035, colour: "#ff6a2a" },
			mirroring: Mirroring.ShowMinusZ,
		},
	}),
	[DiscoveryType.Frogmouth]: gltf({
		model: ModelName.Frogmouth,
		options: {
			size: 0.42,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Front,
			yaw: Math.PI / 2,
			footHeight: 0.3,
			idle: frogmouthIdle,
			eyes: { bone: "Head", offset: [-0.0146, 0.0715, 0.0529], spacing: 0.06, colour: "#ffb35c" },
		},
	}),
	[DiscoveryType.Boobook]: gltf({
		model: ModelName.Boobook,
		options: {
			size: 0.32,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.AcrossBranch,
			yaw: Math.PI / 6,
			footHeight: 0.16,
			footForward: 0.02,
			idle: boobookIdle,
			eyes: { bone: "Head", offset: [0.0189, 0.0122, 0.0392], spacing: 0.043, colour: "#ff9f5a" },
			mirroring: Mirroring.ShowPlusZ,
		},
	}),
	// A hiker may be a man or a woman.
	[DiscoveryType.Hiker]: gltf(
		{
			model: ModelName.Hiker,
			options: {
				size: 1.75,
				dimension: ModelDimension.Height,
				orientation: ModelOrientation.Front,
				animation: "idle",
				glow: { ...headTorch, offset: [0, 0.085, 0.17] },
			},
		},
		{
			model: ModelName.FemaleHiker,
			options: {
				size: 1.68,
				dimension: ModelDimension.Height,
				orientation: ModelOrientation.Front,
				animation: "look_around",
				glow: { ...headTorch, offset: [0, 0.085, 0.165] },
			},
		},
	),
	[DiscoveryType.MountainBike]: gltf({ model: ModelName.MountainBike, options: mountainBikeOptions }),
	[DiscoveryType.Biker]: composite(
		[ModelName.MountainBike, ModelName.Biker],
		[],
		([bike, rider], _textured, seed, context) => createBiker(bike, rider, seed, context),
	),
	[DiscoveryType.Emu]: gltf({
		model: ModelName.Emu,
		options: {
			size: 1.6,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.Profile,
			idle: emuIdle,
			eyes: { bone: "Head", offset: [0.05, 0.095, 0.01], spacing: 0.085, colour: "#ff8a4a" },
		},
	}),
	[DiscoveryType.CrimsonRosella]: gltf({
		model: ModelName.CrimsonRosella,
		options: {
			size: 0.35,
			dimension: ModelDimension.Height,
			orientation: ModelOrientation.AcrossBranch,
			yaw: Math.PI * 0.75,
			footHeight: 0.5,
			footForward: 0.028,
			idle: crimsonRosellaIdle,
			// Only its left wing has the pale blue band.
			mirroring: Mirroring.ShowMinusZ,
		},
	}),
	[DiscoveryType.RedBellyBlackSnake]: gltf({
		model: ModelName.RedBellyBlackSnake,
		options: {
			size: 0.7,
			dimension: ModelDimension.Length,
			orientation: ModelOrientation.Front,
			yaw: -Math.PI / 2 + 0.7,
			footing: 0.5,
			footingAcross: 0.5,
			idle: redBellyBlackSnakeIdle,
			eyes: { bone: "Head", offset: [0.0185, 0.0226, 0.0185], spacing: 0.04, colour: "#ffb070" },
			threat: redBellyBlackSnakeThreat,
			rim: 0.3,
		},
	}),
	[DiscoveryType.GardenOrbWeaver]: composite(
		[ModelName.GardenOrbWeaver],
		[],
		([spider], _textured, seed, context) => createOrbWeaver(spider, seed, context),
	),
	[DiscoveryType.Music]: composite(
		[ModelName.Gramophone],
		[TextureSet.RoughBark],
		([gramophone], [bark], seed, context) => createGramophone(gramophone, bark, seed, context),
	),
	[DiscoveryType.Tent]: { kind: ModelKind.Procedural, create: createTent },
	[DiscoveryType.ShadowPassenger]: { kind: ModelKind.Procedural, create: createShadowPassenger },
	[DiscoveryType.BogongMoths]: { kind: ModelKind.Procedural, create: createBogongMoths },
	[DiscoveryType.BurningAirman]: composite(
		[ModelName.Airman],
		[],
		([figure], _textured, seed, context) => createBurningAirman(figure, seed, context),
	),
	[DiscoveryType.Yowie]: composite([ModelName.Yowie], [], ([figure], _textured, seed, context) => createYowie(figure, seed, context)),
};

function loadedModel(name: ModelName, assets: AssetLibrary): GLTF {
	const model = assets.loadedModel(name);
	if (!model)
		throw new Error(`Model ${name} is drawn before it has loaded.`);

	return model;
}

function gltfEntry(variants: readonly [GltfEntry, ...GltfEntry[]], variant: number): GltfEntry {
	const entry = variants[variant];
	if (!entry)
		throw new RangeError(`Variant ${variant} does not exist; there are ${variants.length}.`);

	return entry;
}

// Builds the model for a discovery's variant. A discovery is placed only once every model it needs has loaded. Each
// variant is seeded by its own number, so its look, idle phase and blink timing are the same wherever it is built.
export function createDiscoveryVisual(type: DiscoveryType, variant: number, context: ModelContext): DiscoveryVisual {
	const spec = models[type];
	const seed = variant + 1;
	switch (spec.kind) {
		case ModelKind.Gltf: {
			const entry = gltfEntry(spec.variants, variant);
			return new GltfDiscoveryModel(loadedModel(entry.model, context.assets), entry.options, seed, context.light);
		}
		case ModelKind.Composite:
		case ModelKind.Procedural:
			return spec.create(seed, context);
	}
}

export function discoveryVariantCount(type: DiscoveryType): number {
	const spec = models[type];
	return spec.kind === ModelKind.Gltf ? spec.variants.length : 1;
}

// A discovery with variants picks one per placement from its own stream of the seed.
export function discoveryVariantFor(type: DiscoveryType, seed: number): number {
	const count = discoveryVariantCount(type);
	return Math.min(count - 1, Math.floor(new SeededRandom(seed).fork("variant").next() * count));
}

export function discoveryModelDependencies(type: DiscoveryType, variant: number): readonly ModelName[] {
	const spec = models[type];
	switch (spec.kind) {
		case ModelKind.Gltf:
			return [gltfEntry(spec.variants, variant).model];
		case ModelKind.Composite:
			return spec.models;
		case ModelKind.Procedural:
			return [];
	}
}

export function discoveryModelNames(types: readonly DiscoveryType[]): ModelName[] {
	const names = types.flatMap((type) => Array.from(
		{ length: discoveryVariantCount(type) },
		(_, variant) => discoveryModelDependencies(type, variant),
	).flat());
	return [...new Set(names)];
}

// Resolves once every model a discovery's variant needs has loaded and its textures, when enabled, have settled. A
// texture that fails leaves the procedural material in place, but a model that fails rejects.
export function discoveryAssetsLoaded(type: DiscoveryType, variant: number, assets: AssetLibrary, texturesEnabled: boolean): Promise<void> {
	const spec = models[type];
	const textures = texturesEnabled && spec.kind === ModelKind.Composite ? spec.textures : [];
	const loads: Promise<unknown>[] = [
		...discoveryModelDependencies(type, variant).map((name) => assets.model(name)),
		// The library warns about a set that fails.
		...textures.map((set) => assets.textureSet(set).catch(() => undefined)),
	];
	return Promise.all(loads).then(() => undefined);
}
