import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it, vi } from "vitest";
import { bareForestParams } from "../../test/bareForestParams";
import { noPlants } from "../../test/configs";
import { boxModel } from "../../test/gltf";
import { ModelName } from "../types/Assets";
import { QualityLevel } from "../types/QualityLevel";
import { carryOver, createRuntime } from "./createRuntime";

const search = "?seed=7&quality=high&test";
const params = bareForestParams(search);
const withIssue = { spark: { distance: 9999 } };

describe("createRuntime", () => {
	it("keeps the spark field, the particles and the asset library when a restart keeps the texture size", () => {
		const first = createRuntime(params, false);

		const second = createRuntime(params, true, carryOver(first, noPlants));

		expect(second.simulation).not.toBe(first.simulation);
		expect(second.simulation.seed).toBe(first.simulation.seed);
		expect(second.sparkField).toBe(first.sparkField);
		expect(second.particles).toBe(first.particles);
		expect(second.assets).toBe(first.assets);
	});

	it("keeps the asset library when a quality step has lowered the texture size", () => {
		const first = createRuntime(params, false);
		first.config.setQuality(QualityLevel.Low);

		const second = createRuntime(params, true, carryOver(first, noPlants));

		expect(first.config.current.quality.textureSize).toBe(1024);
		expect(second.config.current.quality.textureSize).toBe(1024);
		expect(second.assets).toBe(first.assets);
		expect(second.assets.textureSize).toBe(1024);
	});

	it("keeps the library, its models and the quality governor across a restart after a quality step", async () => {
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(boxModel());
		const first = createRuntime(params, false);
		const model = await first.assets.model(ModelName.Kangaroo);
		first.config.setQuality(QualityLevel.Low);

		const second = createRuntime(params, true, carryOver(first, noPlants));

		expect(second.config.qualityLevel).toBe(QualityLevel.Low);
		expect(second.assets).toBe(first.assets);
		expect(second.assets.loadedModel(ModelName.Kangaroo)).toBe(model);
		expect(second.qualityGovernor).toBe(first.qualityGovernor);
	});

	it("keeps the asset library when a developer override of the texture size is refused", () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const first = createRuntime(params, false);
		first.config.setQuality(QualityLevel.Low);

		const second = createRuntime(params, false, carryOver(first, { ...noPlants, quality: { textureSize: 768 } }));

		expect(second.assets).toBe(first.assets);
	});

	it("loads textures at the new size when a developer override changes it, keeping the library", () => {
		const first = createRuntime(params, false);
		const before = first.assets.textureSize;

		const second = createRuntime(params, false, carryOver(first, { ...noPlants, quality: { textureSize: 512 } }));

		expect(before).toBe(1024);
		expect(second.assets).toBe(first.assets);
		expect(second.assets.textureSize).toBe(512);
		expect(second.particles).toBe(first.particles);
	});

	it("warns about a ?config issue once when React calls the initialiser twice for one mount", () => {
		const mounted = bareForestParams(search, withIssue);
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		createRuntime(mounted, false);
		createRuntime(mounted, false);

		expect(warn).toHaveBeenCalledOnce();
	});

	it("warns about a ?config issue again when the forest is mounted again", () => {
		const first = bareForestParams(search, withIssue);
		const second = bareForestParams(search, withIssue);
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		createRuntime(first, false);
		createRuntime(second, false);

		expect(warn).toHaveBeenCalledTimes(2);
	});
});
