import { renderHook, type RenderHookResult } from "@testing-library/react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it, type MockInstance, vi } from "vitest";
import { bareForestParams } from "../../test/bareForestParams";
import { boxModel } from "../../test/gltf";
import { discoveryModelNames } from "../discoveries/models/registry";
import { createRuntime } from "../scene/createRuntime";
import type { ExperienceRuntime } from "../scene/ExperienceContext";
import { ModelName } from "../types/Assets";
import { DiscoveryType } from "../types/Discovery";
import type { AssetLibrary } from "./AssetLibrary";
import { useAssetPreload } from "./useAssetPreload";

const params = bareForestParams("?seed=7&quality=high&test");
const discoveryTypes = Object.values(DiscoveryType);
// The library's own tests cover its retries, so these see a failure at once.
const failFast = bareForestParams("?seed=7&quality=high&test", { downloads: { retries: 0 } });

interface Preload {
	runtime: ExperienceRuntime;
	textures: MockInstance<AssetLibrary["preloadTextures"]>;
	models: MockInstance<AssetLibrary["preload"]>;
}

// The downloads themselves are AssetLibrary's to test, so these tests watch what is requested.
function watchedRuntime(search = params): Preload {
	const runtime = createRuntime(search, false);
	return {
		runtime,
		textures: vi.spyOn(runtime.assets, "preloadTextures").mockImplementation(() => undefined),
		models: vi.spyOn(runtime.assets, "preload").mockImplementation(() => undefined),
	};
}

interface PreloadProps {
	runtime: ExperienceRuntime;
	enabled: boolean;
}

function renderPreload(runtime: ExperienceRuntime, enabled: boolean): RenderHookResult<void, PreloadProps> {
	return renderHook((props: PreloadProps) => useAssetPreload(props.runtime, props.enabled), { initialProps: { runtime, enabled } });
}

describe("useAssetPreload", () => {
	it("requests nothing while the forest cannot be shown", () => {
		const { runtime, textures, models } = watchedRuntime();

		renderPreload(runtime, false);

		expect(textures).not.toHaveBeenCalled();
		expect(models).not.toHaveBeenCalled();
	});

	it("requests the textures and the models of the visit's discovery types and the bats", () => {
		const { runtime, textures, models } = watchedRuntime();

		renderPreload(runtime, true);

		expect(textures).toHaveBeenCalledOnce();
		expect(models).toHaveBeenCalledExactlyOnceWith([...discoveryModelNames(discoveryTypes), ModelName.Bat]);
	});

	it("leaves the textures alone when textures are turned off", () => {
		const { textures, models, runtime } = watchedRuntime(
			bareForestParams("?seed=7&test", { textures: { enabled: false } }),
		);

		renderPreload(runtime, true);

		expect(textures).not.toHaveBeenCalled();
		expect(models).toHaveBeenCalledOnce();
	});

	it("starts the downloads once the forest can be shown", () => {
		const { runtime, models } = watchedRuntime();
		const view = renderPreload(runtime, false);

		view.rerender({ runtime, enabled: true });

		expect(models).toHaveBeenCalledOnce();
	});

	it("does not request the downloads again when the forest renders again with the same runtime", () => {
		const { runtime, models } = watchedRuntime();
		const view = renderPreload(runtime, true);

		view.rerender({ runtime, enabled: true });

		expect(models).toHaveBeenCalledOnce();
	});

	it("requests the downloads for a new runtime that replaces the first", () => {
		const first = watchedRuntime();
		const second = watchedRuntime();
		const view = renderPreload(first.runtime, true);

		view.rerender({ runtime: second.runtime, enabled: true });

		expect(second.models).toHaveBeenCalledOnce();
	});

	it("holds back every discovery type until its models have been drawn", () => {
		const { runtime } = watchedRuntime();

		renderPreload(runtime, true);

		expect(discoveryTypes.filter((type) => runtime.simulation.discoveries.isLoaded(type))).toEqual([]);
	});

	it("warns about a model that fails to download and keeps its type held back", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
		const runtime = createRuntime(failFast, false);
		vi.spyOn(runtime.assets, "preloadTextures").mockImplementation(() => undefined);

		renderPreload(runtime, true);

		await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(`Failed to load model ${ModelName.Bat}.`, expect.any(Error)));
		expect(discoveryTypes.filter((type) => runtime.simulation.discoveries.isLoaded(type))).toEqual([]);
	});

	it("counts a failed model download as settled, so the loading screen can lift", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation((url) => (
			url.endsWith(`/${ModelName.Bat}.glb`) ? Promise.reject(new Error("offline")) : Promise.resolve(boxModel())
		));
		const runtime = createRuntime(failFast, false);
		vi.spyOn(runtime.assets, "preloadTextures").mockImplementation(() => undefined);

		renderPreload(runtime, true);

		await vi.waitFor(() => expect(runtime.assets.pending).toBe(0));
		expect(runtime.assets.progress).toBe(1);
	});
});
