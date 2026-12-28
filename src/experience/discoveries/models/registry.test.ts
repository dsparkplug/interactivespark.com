import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { modelContext } from "../../../test/discoveryLight";
import { flushPromises } from "../../../test/flushPromises";
import { AssetLibrary } from "../../assets/AssetLibrary";
import { ModelName, TextureSet, type TextureTriple } from "../../types/Assets";
import { DiscoveryType } from "../../types/Discovery";
import type { DiscoveryVisual } from "./DiscoveryVisual";
import {
	createDiscoveryVisual,
	discoveryAssetsLoaded,
	discoveryModelDependencies,
	discoveryModelNames,
	discoveryVariantCount,
} from "./registry";
import { createTent } from "./tent";

describe("discoveryModelNames", () => {
	it("lists every model the discoveries are built from, including variants and built models' parts", () => {
		const names = discoveryModelNames(Object.values(DiscoveryType));

		expect(names).toEqual(expect.arrayContaining([
			ModelName.Hiker,
			ModelName.FemaleHiker,
			ModelName.MountainBike,
			ModelName.Biker,
			ModelName.Gramophone,
		]));
	});

	it("leaves out the models of discovery types that cannot appear", () => {
		const types = Object.values(DiscoveryType).filter((type) => type !== DiscoveryType.Music);

		expect(discoveryModelNames(types)).not.toContain(ModelName.Gramophone);
	});
});

describe("createDiscoveryVisual", () => {
	const context = modelContext(DiscoveryType.Kangaroo);

	it("refuses to build an animal whose model has not loaded", () => {
		expect(() => createDiscoveryVisual(DiscoveryType.Kangaroo, 0, context)).toThrow(/before it has loaded/);
	});

	it("builds a discovery drawn in code without waiting for any download", () => {
		expect(discoveryModelDependencies(DiscoveryType.Tent, 0)).toEqual([]);
		expect(() => createDiscoveryVisual(DiscoveryType.Tent, 0, context).dispose()).not.toThrow();
	});

	it("seeds a variant by its number plus one, so placed scenes keep their look", () => {
		const positions = (visual: DiscoveryVisual): number[][] => visual.group.children.map(({ position }) => position.toArray());

		const built = createDiscoveryVisual(DiscoveryType.Tent, 0, context);

		expect(positions(built)).toEqual(positions(createTent(1, context)));
	});

	it("refuses a variant that does not exist", () => {
		const missing = discoveryVariantCount(DiscoveryType.Hiker);

		expect(() => createDiscoveryVisual(DiscoveryType.Hiker, missing, context)).toThrow(RangeError);
	});

	it("offers a variant for each of a discovery's models", () => {
		expect(discoveryVariantCount(DiscoveryType.Hiker)).toBe(2);
		expect(discoveryModelDependencies(DiscoveryType.Hiker, 1)).toEqual([ModelName.FemaleHiker]);
		expect(discoveryModelDependencies(DiscoveryType.Biker, 0)).toEqual([ModelName.MountainBike, ModelName.Biker]);
	});
});

describe("discoveryAssetsLoaded", () => {
	function libraryWithBarkPending(): { assets: AssetLibrary; textureSet: ReturnType<typeof vi.fn>; resolveBark: () => void } {
		const assets = new AssetLibrary(512, () => defaultConfig.downloads);
		vi.spyOn(assets, "model").mockResolvedValue({} as GLTF);
		let resolveBark: () => void = () => undefined;
		const bark = new Promise<TextureTriple>((resolve) => {
			resolveBark = () => resolve([] as unknown as TextureTriple);
		});
		const textureSet = vi.fn(() => bark);
		vi.spyOn(assets, "textureSet").mockImplementation(textureSet);
		return { assets, textureSet, resolveBark };
	}

	async function isSettled(promise: Promise<void>): Promise<boolean> {
		let settled = false;
		void promise.then(() => {
			settled = true;
		});
		await flushPromises();
		return settled;
	}

	it("waits for the gramophone's bark textures when textures are enabled", async () => {
		const { assets, resolveBark } = libraryWithBarkPending();
		const loaded = discoveryAssetsLoaded(DiscoveryType.Music, 0, assets, true);
		const settledBeforeBark = await isSettled(loaded);

		resolveBark();

		expect(settledBeforeBark).toBe(false);
		expect(await isSettled(loaded)).toBe(true);
	});

	it("still lets a discovery be placed when its textures fail to load, leaving the warning to the library", async () => {
		const assets = new AssetLibrary(512, () => defaultConfig.downloads);
		vi.spyOn(assets, "model").mockResolvedValue({} as GLTF);
		vi.spyOn(assets, "textureSet").mockRejectedValue(new Error("offline"));
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		await discoveryAssetsLoaded(DiscoveryType.Music, 0, assets, true);

		expect(warn).not.toHaveBeenCalled();
	});

	it("neither requests nor waits for textures when they are disabled", async () => {
		const { assets, textureSet } = libraryWithBarkPending();

		const settled = await isSettled(discoveryAssetsLoaded(DiscoveryType.Music, 0, assets, false));

		expect(settled).toBe(true);
		expect(textureSet).not.toHaveBeenCalledWith(TextureSet.RoughBark);
	});
});
