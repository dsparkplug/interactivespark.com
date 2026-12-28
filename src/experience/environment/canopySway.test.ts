import { Color, InstancedBufferAttribute, Matrix4 } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { branchPoint, treeFormOf, treeLocalToWorld, trunkPoint } from "../procedural/treeForms";
import { treeSway } from "../shared/treeSway";
import { type Vec3, vec3 } from "../shared/vec3";
import type { TreeInstance } from "../types/ForestChunk";
import { branchVertexCount, createTrunkGeometry, trunkVertexCount } from "./geometry";
import { canopySway, writeTree } from "./instanceWriters";

const fullTurn = Math.PI * 2;
const strength = defaultConfig.trees.swayStrength;
const times = [0, 1.3, 4.7, 9.2];
const samples = 1000;

interface Tube {
	point: (t: number, out: Vec3) => Vec3;
	first: number;
	last: number;
}

// The trunk geometry's uv v, which the bark's sway reads, at the point of the tree nearest a world position. The
// trunk and each branch are sampled along their centrelines, with v running from each tube's first ring to its last.
function trunkHeightShareAt(tree: TreeInstance, position: Vec3): number {
	const form = treeFormOf(tree);
	const uv = createTrunkGeometry(form).getAttribute("uv");
	const tubes: Tube[] = [
		{ point: (t, out) => trunkPoint(form, t, out), first: 0, last: trunkVertexCount - 1 },
		...form.branches.map((branch, index) => {
			const first = trunkVertexCount + index * branchVertexCount;
			return { point: (t: number, out: Vec3) => branchPoint(form, branch, t, out), first, last: first + branchVertexCount - 1 };
		}),
	];
	const local = vec3();
	const world = vec3();
	let nearest = Infinity;
	let share = 0;
	for (const tube of tubes) {
		const start = uv.getY(tube.first);
		const end = uv.getY(tube.last);
		for (let step = 0; step <= samples; step++) {
			const t = step / samples;
			treeLocalToWorld(tree, tube.point(t, local), world);
			const distance = Math.hypot(world.x - position.x, world.y - position.y, world.z - position.z);
			if (distance < nearest) {
				nearest = distance;
				share = start + (end - start) * t;
			}
		}
	}
	return share;
}

describe("canopySway", () => {
	it("moves the point a leaf card hangs from exactly as its tree sways there", { timeout: slowTestTimeout }, () => {
		const chunk = generateBareChunk(0, 7, testGround(21), defaultConfig);
		const values = new InstancedBufferAttribute(new Float32Array(chunk.canopy.length * 2), 2);
		const matrix = new Matrix4();
		const colour = new Color();

		chunk.canopy.forEach((canopy, index) => canopySway.write(canopy, values, index));

		expect(chunk.canopy.length).toBeGreaterThan(0);
		chunk.canopy.forEach((canopy, index) => {
			const tree = chunk.trees.find((candidate) => candidate.x === canopy.treeX && candidate.z === canopy.treeZ);
			if (!tree)
				throw new Error("Expected every leaf card to hang from a tree in its chunk.");

			const treePhase = writeTree(tree, matrix, colour) * fullTurn;
			const treeShare = trunkHeightShareAt(tree, canopy);
			for (const time of times) {
				const card = treeSway(time, values.getX(index) * fullTurn, values.getY(index), strength);
				expect(card).toBeCloseTo(treeSway(time, treePhase, treeShare, strength), 3);
			}
		});
	});
});
