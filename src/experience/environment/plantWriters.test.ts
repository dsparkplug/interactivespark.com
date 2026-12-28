import { Color, InstancedBufferAttribute, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { imageHalfWidth } from "../procedural/plantForms";
import { PlantImage } from "../types/Assets";
import type { PlantClump } from "../types/Plants";
import { clumpPiece, writeClump } from "./plantWriters";

const clump: PlantClump = { image: PlantImage.FlaxLily, x: 3, y: 1, z: -2, height: 0.8, rotation: 0, tint: 0.5, wind: 0.6 };

describe("writeClump", () => {
	it("stands a clump at its place, as tall as it is and as wide as the part of its image that shows", () => {
		const matrix = new Matrix4();

		writeClump(clump, matrix, new Color());

		const foot = new Vector3(0, 0, 0).applyMatrix4(matrix);
		const corner = new Vector3(0.5, 1, 0).applyMatrix4(matrix);
		expect(foot.toArray()).toEqual([clump.x, clump.y, clump.z]);
		expect(corner.y - foot.y).toBeCloseTo(clump.height);
		expect(corner.x - foot.x).toBeCloseTo(imageHalfWidth(clump.image) * clump.height);
	});
});

describe("clumpPiece", () => {
	it("gives a clump its wind and no sway, since it stands on the ground", () => {
		const attribute = new InstancedBufferAttribute(new Float32Array(clumpPiece.itemSize), clumpPiece.itemSize);

		clumpPiece.write(clump, attribute, 0);

		expect(attribute.getY(0)).toBeCloseTo(clump.wind);
		expect(attribute.getW(0)).toBe(0);
	});
});
