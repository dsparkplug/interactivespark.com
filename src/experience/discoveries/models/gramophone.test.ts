import { describe, expect, it, vi } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { boxModel } from "../../../test/gltf";
import { DiscoveryType } from "../../types/Discovery";
import { GltfDiscoveryModel } from "./GltfDiscoveryModel";
import { createGramophone } from "./gramophone";
import { stumpHeight } from "./TreeStump";

describe("Gramophone", () => {
	it("reports a body from the foot of its stump to the top of the gramophone standing on it", () => {
		const context = modelContext(DiscoveryType.Music);

		const { body } = createGramophone(boxModel(), undefined, 1, context);

		expect(body?.bottom).toBe(0);
		expect(body?.top).toBeCloseTo(stumpHeight + 0.7);
		expect(body?.side).toBeGreaterThan(0);
	});

	it("starts the gramophone again from rest each time it is placed", () => {
		const gramophone = createGramophone(boxModel(), undefined, 1, modelContext(DiscoveryType.Music));
		const settle = vi.spyOn(GltfDiscoveryModel.prototype, "settle");

		gramophone.settle?.({ heightAt: () => 0 });

		expect(settle).toHaveBeenCalledTimes(1);
	});
});
