import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
	type BufferGeometry,
	Line,
	type Material,
	Mesh,
	type Object3D,
	Points,
	Sprite,
} from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { completeModel } from "../../../test/gltf";
import { DiscoveryType } from "../../types/Discovery";
import { runClip } from "./burningAirmanShelter";
import type { DiscoveryVisual } from "./DiscoveryVisual";
import { createDiscoveryVisual, discoveryVariantCount } from "./registry";
import { lungeClip, sitClip } from "./yowieShelter";

type Resource = BufferGeometry | Material;

// Every clip a model plays, so none is missing from the stand-in model.
const clipNames = ["ArmatureAction", "idle", "look_around", runClip, sitClip, lungeClip];

// `instanceof` alone types a drawn object's geometry and material as any.
function isDrawn(object: Object3D): object is Object3D & { geometry: BufferGeometry; material: Material | Material[] } {
	return object instanceof Mesh || object instanceof Sprite || object instanceof Points || object instanceof Line;
}

function resourcesOf(visual: DiscoveryVisual): Set<Resource> {
	const found = new Set<Resource>();
	visual.group.traverse((object) => {
		if (isDrawn(object)) {
			found.add(object.geometry);
			for (const material of [object.material].flat())
				found.add(material);
		}
	});
	return found;
}

const variants = Object.values(DiscoveryType).flatMap((type) =>
	Array.from({ length: discoveryVariantCount(type) }, (_, variant) => ({ type, variant })));

describe("discovery models", () => {
	it.each(variants)("dispose every geometry and material that $type variant $variant owns", ({ type, variant }) => {
		// Arrange
		const context = modelContext(type);
		const loaded = new Map<string, GLTF>();
		vi.spyOn(context.assets, "loadedModel").mockImplementation((name) => {
			const model = loaded.get(name) ?? completeModel(clipNames);
			loaded.set(name, model);
			return model;
		});
		const visual = createDiscoveryVisual(type, variant, context);
		// Whatever a second copy also draws, such as the loaded model's geometry, belongs to someone else.
		const shared = resourcesOf(createDiscoveryVisual(type, variant, context));
		const owned = [...resourcesOf(visual)].filter((resource) => !shared.has(resource));
		const disposed = new Set<Resource>();
		for (const resource of owned)
			resource.addEventListener("dispose", () => disposed.add(resource));

		// Act
		visual.dispose();

		// Assert
		expect(owned.length).toBeGreaterThan(0);
		expect(owned.filter((resource) => !disposed.has(resource)).map((resource) => resource.type)).toEqual([]);
	});
});
