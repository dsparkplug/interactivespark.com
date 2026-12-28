import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bareForestParams } from "../../test/bareForestParams";
import { noPlants } from "../../test/configs";
import { boxModel } from "../../test/gltf";
import { ModelName } from "../types/Assets";
import { AssetHold } from "./AssetHold";
import { carryOver, createRuntime } from "./createRuntime";
import { ExperienceContext, type ExperienceRuntime } from "./ExperienceContext";

const params = bareForestParams("?seed=7&quality=high&test");

function forest(runtime: ExperienceRuntime, generation: number): ReactNode {
	return (
		<ExperienceContext key={generation} value={runtime}>
			<AssetHold />
		</ExperienceContext>
	);
}

describe("AssetHold", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	it("keeps a library that the next forest carries over", () => {
		const first = createRuntime(params, false);
		const second = createRuntime(params, true, carryOver(first, noPlants));
		const dispose = vi.spyOn(first.assets, "dispose");
		const view = render(forest(first, 0));

		view.rerender(forest(second, 1));
		vi.runAllTimers();

		expect(dispose).not.toHaveBeenCalled();
	});

	it("keeps the models when a forest with another texture size replaces it", async () => {
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(boxModel());
		const first = createRuntime(params, false);
		const view = render(forest(first, 0));
		const model = await first.assets.model(ModelName.Kangaroo);
		const second = createRuntime(params, false, carryOver(first, { ...noPlants, quality: { textureSize: 512 } }));

		view.rerender(forest(second, 1));
		vi.runAllTimers();

		expect(second.assets).toBe(first.assets);
		expect(second.assets.textureSize).toBe(512);
		expect(second.assets.loadedModel(ModelName.Kangaroo)).toBe(model);
	});
});
