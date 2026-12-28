import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { spineAttribute } from "../src/experience/materials/spineColour.ts";
import { ModelName } from "../src/experience/types/Assets.ts";
import { glbJson } from "./modelLabel.ts";
import { spineHeights } from "./spineHeights.ts";

const models = path.resolve(import.meta.dirname, "..", "src", "experience", "assets", "files", "models");

const side = 9;
const middle = Math.floor(side / 2) * side + Math.floor(side / 2);

// A flat square grid facing up, with the centre vertex raised into a spike.
function spikedGrid(spike: number): { positions: number[]; normals: number[]; index: number[] } {
	const positions: number[] = [];
	const normals: number[] = [];
	const index: number[] = [];
	for (let row = 0; row < side; row++) {
		for (let column = 0; column < side; column++) {
			const vertex = row * side + column;
			positions.push(column, vertex === middle ? spike : 0, row);
			normals.push(0, 1, 0);
		}
	}
	for (let row = 0; row < side - 1; row++) {
		for (let column = 0; column < side - 1; column++) {
			const corner = row * side + column;
			index.push(corner, corner + side, corner + 1, corner + 1, corner + side, corner + side + 1);
		}
	}
	return { positions, normals, index };
}

describe("spineHeights", () => {
	it("gives a spike's tip the greatest height and leaves the flat surface far from it at nothing", () => {
		const { positions, normals, index } = spikedGrid(3);

		const heights = spineHeights(positions, normals, index, 8, 1);

		expect(heights[middle]).toBe(1);
		expect(heights[0]).toBeCloseTo(0, 2);
		expect(heights[side * side - 1]).toBeCloseTo(0, 2);
	});

	it("gives vertices that share a position along a seam the same height", () => {
		const { positions, normals, index } = spikedGrid(3);
		positions.push(...positions.slice(middle * 3, middle * 3 + 3));
		normals.push(0, 1, 0);
		index.push(middle - 1, side * side, middle + side);

		const heights = spineHeights(positions, normals, index, 8, 1);

		expect(heights[side * side]).toBe(heights[middle]);
	});

	it("leaves a surface with nothing standing out at nothing", () => {
		const { positions, normals, index } = spikedGrid(0);

		const heights = spineHeights(positions, normals, index, 8, 0.98);

		expect(Math.max(...heights)).toBe(0);
	});
});

describe("The shipped echidna", () => {
	it("carries its spine heights under the name its material reads", () => {
		const model = glbJson(readFileSync(path.join(models, `${ModelName.Echidna}.glb`))) as {
			meshes: { primitives: { attributes: Record<string, number> }[] }[];
		};
		const names = model.meshes.flatMap(({ primitives }) => primitives.map(({ attributes }) => Object.keys(attributes)));

		expect(names.length).toBeGreaterThan(0);
		for (const attributes of names)
			expect(attributes.map((name) => name.toLowerCase())).toContain(spineAttribute);
	});
});
