import { describe, expect, it } from "vitest";
import { emptyChunk } from "../../test/forestChunks";
import { addScaledVec3, copyVec3, normaliseVec3, subtractVec3, vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { RootInstance, TreeInstance } from "../types/ForestChunk";
import { clearInTrees, clearOfBranches, clearOfStub } from "./clearance";
import { SeededRandom } from "./seededRandom";
import { stubPoint, twigReach, twigsFrom } from "./stubShape";
import { branchPoint, branchRadiusAt, branchTip, treeFormOf, treeLocalToWorld, trunkPoint } from "./treeForms";

const tree: TreeInstance = { along: 0, x: 0, y: 0, z: 0, height: 16, girth: 1, rotation: 0.4, leanX: 0.05, leanZ: -0.03, form: 0, tint: 0 };
const form = treeFormOf(tree);
const chunk = emptyChunk(0, { end: 20, trees: [tree] });
const lowest = 0;
const branch = form.branches[lowest];

// A point on the lowest branch's curve, in the world.
function onBranch(t: number) {
	if (!branch)
		throw new Error("Form 0 has no branches.");

	return treeLocalToWorld(tree, branchPoint(form, branch, t, vec3()), vec3());
}

describe("clearOfBranches", () => {
	it("follows a branch's curve rather than the straight line between its ends", () => {
		if (!branch)
			throw new Error("Form 0 has no branches.");

		const start = treeLocalToWorld(tree, trunkPoint(form, branch.height, vec3()), vec3());
		const tip = treeLocalToWorld(tree, branchTip(form, branch, vec3()), vec3());
		const middle = onBranch(0.5);
		const straight = vec3((start.x + tip.x) / 2, (start.y + tip.y) / 2, (start.z + tip.z) / 2);

		expect(Math.hypot(middle.x - straight.x, middle.y - straight.y, middle.z - straight.z)).toBeGreaterThan(0.1);
		expect(clearOfBranches(tree, middle, 0.02)).toBe(false);
		expect(clearOfBranches(tree, straight, 0.02)).toBe(true);
	});

	it("counts the full thickness of a slim tree's branches, which its girth narrows across but not up", () => {
		if (!branch)
			throw new Error("Form 0 has no branches.");

		const slim: TreeInstance = { ...tree, girth: 0.5 };
		const point = treeLocalToWorld(slim, branchPoint(form, branch, 0.5, vec3()), vec3());
		const thickness = branchRadiusAt(form, branch, 0.5) * slim.height;
		point.y += thickness * 0.8;

		expect(clearOfBranches(slim, point, 0)).toBe(false);
	});

	it("leaves out the branch it is told to skip", () => {
		expect(clearOfBranches(tree, onBranch(0.8), 0.05, lowest)).toBe(true);
	});
});

describe("clearInTrees", () => {
	it("lets an animal sit on its own branch, but not cling to the trunk through it", () => {
		const body = onBranch(0.8);

		expect(clearInTrees(chunk, body, 0.05, { kind: AnchorKind.Branch, tree, limb: lowest })).toBe(true);
		expect(clearInTrees(chunk, body, 0.05, { kind: AnchorKind.TrunkHigh, tree })).toBe(false);
	});

	it("keeps an animal on a stub clear of its own tree's living branches", () => {
		expect(clearInTrees(chunk, onBranch(0.8), 0.05, { kind: AnchorKind.Branch, tree })).toBe(false);
	});
});

describe("clearOfStub", () => {
	const stub: RootInstance = { x: 0, y: 3, z: 0, yaw: 0.3, pitch: 0.2, length: 1.2, radius: 0.06, tint: 0 };
	const above = (t: number, by: number) => {
		const point = stubPoint(stub, t, vec3());
		point.y += by;
		return point;
	};

	it("keeps a sphere out of a stub's twigs as well as its wood, but no further", () => {
		expect(clearOfStub(stub, above(0.9, stub.radius * 4), 0.01)).toBe(false);
		expect(clearOfStub(stub, above(0.9, stub.radius * (twigReach + 2)), 0.01)).toBe(true);
	});

	it("lets a sphere come close to a stub nearer the trunk than its twigs start", () => {
		expect(clearOfStub(stub, above(0.05, stub.radius * 4), 0.01)).toBe(true);
	});

	it("refuses every point among a stub's twigs, however short and thick the stub", () => {
		const random = new SeededRandom(3);
		const twigStart = vec3();
		const tip = vec3();
		const outwards = vec3();
		const point = vec3();
		let checked = 0;
		for (let i = 0; i < 2000; i++) {
			const perch: RootInstance = {
				x: random.range(-5, 5),
				y: random.range(2, 6),
				z: random.range(-5, 5),
				yaw: random.range(0, Math.PI * 2),
				pitch: random.range(0, 0.45),
				length: random.chance(0.5) ? 1 : random.range(1, 1.6),
				radius: random.chance(0.5) ? 0.08 : random.range(0.05, 0.08),
				tint: 0,
			};
			stubPoint(perch, twigsFrom, twigStart);
			stubPoint(perch, 1, tip);
			subtractVec3(outwards, tip, twigStart);
			// Half the points are around the tip, where the twigs reach furthest from the stub's middle.
			const along = random.chance(0.5) ? 1 : random.next();
			const outwardsShare = random.range(0, 3) / Math.hypot(outwards.x, outwards.y, outwards.z);
			const direction = addScaledVec3(vec3(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)), outwards, outwardsShare);
			normaliseVec3(direction);
			addScaledVec3(addScaledVec3(copyVec3(point, twigStart), outwards, along), direction, perch.radius * twigReach * 0.99);
			if ((point.x - twigStart.x) * outwards.x + (point.y - twigStart.y) * outwards.y + (point.z - twigStart.z) * outwards.z < 0)
				continue;

			expect(clearOfStub(perch, point, 0)).toBe(false);
			checked++;
		}

		expect(checked).toBeGreaterThan(1000);
	});
});
