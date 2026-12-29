import type { Document } from "@gltf-transform/core";
import { spineHeights } from "../build/spineHeights.ts";

// three lower-cases the name, which spineColour.ts reads it by.
const attribute = "_SPINE_HEIGHT";
// Enough smoothing to pull a spine back into the body, and the share of the surface that counts as below the tallest tips.
const smoothing = 24;
const tallest = 0.98;

// Stores each vertex's spine height in the model, because measuring them takes too long to do while the forest runs.
// The heights are the first of a pair, since three gives WebGPU a single quantised number as an integer.
export function markSpines(document: Document): void {
	const buffer = document.getRoot().listBuffers()[0] ?? null;
	for (const mesh of document.getRoot().listMeshes()) {
		for (const primitive of mesh.listPrimitives()) {
			const positions = primitive.getAttribute("POSITION")?.getArray();
			const normals = primitive.getAttribute("NORMAL")?.getArray();
			if (!positions || !normals)
				throw new Error("A mesh to measure for spines has no positions or normals.");

			const heights = spineHeights(positions, normals, primitive.getIndices()?.getArray() ?? null, smoothing, tallest);
			const pairs = new Float32Array(heights.length * 2);
			for (const [vertex, height] of heights.entries())
				pairs[vertex * 2] = height;
			primitive.setAttribute(attribute, document.createAccessor().setType("VEC2").setArray(pairs).setBuffer(buffer));
		}
	}
}
