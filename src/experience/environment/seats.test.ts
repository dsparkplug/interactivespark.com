import { type BufferGeometry, Color, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { rootNominalRadius, stubCentre, stubRadius } from "../procedural/stubShape";
import { branchPoint, branchRadiusAt, treeFormOf, treeForms, treeLocalToWorld } from "../procedural/treeForms";
import { vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { RootInstance, TreeInstance } from "../types/ForestChunk";
import { createStubGeometry, createTrunkGeometry } from "./geometry";
import { writeRoot, writeTree } from "./instanceWriters";

// Raised so that the lowest branches of many trees are low enough to seat an animal.
const config = withConfig({ discoveries: { perchShare: 0.5, perchesPerTree: 2, branchAnchorMaxHeight: 6 } });
const chunks = [3, 4, 5].map((index) => generateBareChunk(index, 11, testGround(23), config));
const material = new MeshBasicMaterial({ side: DoubleSide });
const above = 0.3;
// The drawn wood is faceted, so its surface lies a little inside the curve it is built round, more so on the
// thicker low branches.
const facetTolerance = 0.03;
const stubTolerance = 0.005;

// The highest point of the drawn mesh straight below a spot, searching from a little above it.
function drawnTop(geometry: BufferGeometry, matrix: Matrix4, spot: DiscoveryAnchor): number | undefined {
	const mesh = new Mesh(geometry, material);
	mesh.matrixAutoUpdate = false;
	mesh.matrix.copy(matrix);
	mesh.updateMatrixWorld(true);
	const ray = new Raycaster(new Vector3(spot.x, spot.y + above, spot.z), new Vector3(0, -1, 0), 0, above * 2);
	return ray.intersectObject(mesh)[0]?.point.y;
}

function branchSeats(): { anchor: DiscoveryAnchor; perched: boolean }[] {
	return chunks.flatMap((chunk) => chunk.anchors
		.filter((anchor) => anchor.kind === AnchorKind.Branch)
		.map((anchor) => ({ anchor, perched: chunk.perches.some((perch) => perch.yaw === anchor.branch?.yaw) })));
}

describe("branch seats", () => {
	it("sit on the top of the drawn branch", () => {
		const trunks = treeForms.map((form) => createTrunkGeometry(form));
		const matrix = new Matrix4();
		const seats = branchSeats().filter(({ perched }) => !perched);

		expect(seats.length).toBeGreaterThan(10);
		for (const { anchor } of seats) {
			const tree = anchor.tree;
			const trunk = tree ? trunks[tree.form] : undefined;
			if (!tree || !trunk)
				throw new Error("A branch seat has no tree.");

			writeTree(tree, matrix, new Color());
			expect(Math.abs((drawnTop(trunk, matrix, anchor) ?? Infinity) - anchor.y)).toBeLessThan(facetTolerance);
		}
	});
});

describe("stub seats", () => {
	it("sit on the top of the drawn stub", () => {
		const stub = createStubGeometry([]);
		const matrix = new Matrix4();
		const perches = chunks.flatMap((chunk) => chunk.perches);
		const seats = branchSeats().filter(({ perched }) => perched);

		expect(seats).toHaveLength(perches.length);
		expect(seats.length).toBeGreaterThan(10);
		for (const { anchor } of seats) {
			const perch = perches.find((candidate) => candidate.yaw === anchor.branch?.yaw);
			if (!perch)
				throw new Error("A stub seat has no stub.");

			writeRoot(perch, matrix, new Color());
			expect(Math.abs((drawnTop(stub, matrix, anchor) ?? Infinity) - anchor.y)).toBeLessThan(stubTolerance);
		}
	});
});

describe("stubs", () => {
	// Every tree that cannot seat an animal on its lowest branch grows stubs, some of them under that branch.
	const stubbed = withConfig({ discoveries: { perchShare: 1 } });
	const stubChunks = Array.from({ length: 30 }, (_, index) => generateBareChunk(index, 11, testGround(23), stubbed));
	const samples = 16;
	const branchSamples = 40;

	// How far a stub passes into its own tree's living branches, sampled finely along both.
	function deepestOverlap(perch: RootInstance, tree: TreeInstance): number {
		const form = treeFormOf(tree);
		const matrix = new Matrix4();
		writeRoot(perch, matrix, new Color());
		const width = perch.radius / rootNominalRadius;
		const local = vec3();
		const onBranch = vec3();
		let deepest = -Infinity;
		for (let step = 0; step <= samples; step++) {
			const t = step / samples;
			const centre = stubCentre(t, vec3());
			const point = new Vector3(centre.x, centre.y, centre.z).applyMatrix4(matrix);
			for (const branch of form.branches) {
				for (let along = 0; along <= branchSamples; along++) {
					const u = along / branchSamples;
					treeLocalToWorld(tree, branchPoint(form, branch, u, local), onBranch);
					const reach = stubRadius(t) * width + branchRadiusAt(form, branch, u) * tree.height * tree.girth;
					deepest = Math.max(deepest, reach - point.distanceTo(new Vector3(onBranch.x, onBranch.y, onBranch.z)));
				}
			}
		}
		return deepest;
	}

	it("keep clear of their own tree's living branches", () => {
		const overlaps = stubChunks.flatMap((chunk) => chunk.perches.map((perch) => {
			const apart = (tree: TreeInstance) => Math.hypot(tree.x - perch.x, tree.z - perch.z);
			const tree = chunk.trees.reduce((nearest, candidate) => (apart(candidate) < apart(nearest) ? candidate : nearest));
			return deepestOverlap(perch, tree);
		}));

		expect(overlaps.length).toBeGreaterThan(500);
		expect(overlaps.filter((overlap) => overlap > stubTolerance)).toEqual([]);
	}, slowTestTimeout);
});
