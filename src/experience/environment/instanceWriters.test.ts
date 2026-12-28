import { Color, InstancedBufferAttribute, Matrix4, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { noTree } from "../materials/BarkMaterial";
import { instanceSeedSteps } from "../materials/instanceSeed";
import {
	positionSeed,
	stubBark,
	stubsOf,
	stumpBark,
	treeBark,
	writeFungus,
	writeFungusPool,
	writeStub,
	writeTree,
} from "./instanceWriters";

const chunk = generateBareChunk(0, 7, testGround(21), defaultConfig);

// How long the instance matrix draws a unit step along one of the geometry's axes: 0 for x, 1 for y, 2 for z.
function drawnScale(matrix: Matrix4, axis: number): number {
	return new Vector3().setFromMatrixColumn(matrix, axis).length();
}

describe("positionSeed", () => {
	it("gives nearby positions different whole steps between 0 and 1", () => {
		const seeds = Array.from({ length: 100 }, (_, i) => positionSeed(12.5 + i * 0.01, -40));

		expect(new Set(seeds).size).toBe(seeds.length);
		for (const seed of seeds) {
			expect(seed).toBeGreaterThanOrEqual(0);
			expect(seed).toBeLessThan(1);
			expect(Number.isInteger(seed * instanceSeedSteps)).toBe(true);
		}
	});
});

describe("treeBark", () => {
	it("gives each tree's bark the width and height its trunk is drawn at, and its own seed", () => {
		const values = new InstancedBufferAttribute(new Float32Array(chunk.trees.length * 3), 3);
		const matrix = new Matrix4();

		chunk.trees.forEach((tree, index) => treeBark.write(tree, values, index));

		expect(chunk.trees.length).toBeGreaterThan(0);
		chunk.trees.forEach((tree, index) => {
			const seed = writeTree(tree, matrix, new Color());
			expect(values.getX(index)).toBeCloseTo(drawnScale(matrix, 0), 4);
			expect(values.getX(index)).toBeCloseTo(drawnScale(matrix, 2), 4);
			expect(values.getY(index)).toBe(seed);
			expect(values.getZ(index)).toBeCloseTo(drawnScale(matrix, 1), 4);
		});
	});
});

describe("stubBark", () => {
	const stubs = stubsOf(chunk);

	it("gives each stub's bark the thickness it is drawn at", () => {
		const values = new InstancedBufferAttribute(new Float32Array(stubs.length * 3), 3);
		const matrix = new Matrix4();

		stubs.forEach((stub, index) => stubBark.write(stub, values, index));

		expect(stubs.length).toBeGreaterThan(0);
		stubs.forEach((stub, index) => {
			writeStub(stub, matrix, new Color());
			expect(values.getX(index)).toBeCloseTo(drawnScale(matrix, 1), 4);
		});
	});

	it("gives each stub the seed of the tree it is on, so that it has the same kind of bark", () => {
		const values = new InstancedBufferAttribute(new Float32Array(stubs.length * 3), 3);

		stubs.forEach((stub, index) => stubBark.write(stub, values, index));

		stubs.forEach(({ perch, tree }, index) => {
			const nearest = [...chunk.trees].sort((first, second) =>
				Math.hypot(first.x - perch.x, first.z - perch.z) - Math.hypot(second.x - perch.x, second.z - perch.z))[0];
			expect(tree).toBe(nearest);
			expect(values.getY(index)).toBe(tree && writeTree(tree, new Matrix4(), new Color()));
		});
	});
});

describe("stumpBark", () => {
	it("never gives a stump a tree's seed, so it is never a scribbly gum", () => {
		const values = new InstancedBufferAttribute(new Float32Array(3), 3);

		for (const stump of chunk.stumps) {
			stumpBark.write(stump, values, 0);
			expect(values.getY(0)).toBe(noTree);
		}
		expect(chunk.stumps.length).toBeGreaterThan(0);
	});
});

describe("writeFungus", () => {
	it("turns a fungus to face away from its wood and tips its cap up by its tilt", () => {
		const facing = 0.7;
		const tilt = 0.4;
		const fungus = { x: 1, y: 2, z: 3, size: 0.1, rotation: -facing, tilt, tint: 0.5, phase: 0 };
		const matrix = new Matrix4();

		writeFungus(fungus, matrix, new Color());
		const reach = new Vector3(1, 0, 0).applyMatrix4(matrix).sub(new Vector3(1, 2, 3)).normalize();

		expect(reach.x).toBeCloseTo(Math.cos(facing) * Math.cos(tilt));
		expect(reach.y).toBeCloseTo(Math.sin(tilt));
		expect(reach.z).toBeCloseTo(Math.sin(facing) * Math.cos(tilt));
	});

	it("gives a fungus and its cluster's pool of light the same seed, so they breathe together", () => {
		const phase = 2.5;
		const fungus = { x: 0, y: 0, z: 0, size: 0.1, rotation: 0, tilt: 0, tint: 0.5, phase };
		const pool = { x: 0, y: 0, z: 0, rotation: 0, radius: 0.5, phase };

		const fungusSeed = writeFungus(fungus, new Matrix4(), new Color());
		const poolSeed = writeFungusPool(pool, new Matrix4(), new Color());

		expect(poolSeed).toBe(fungusSeed);
	});
});
