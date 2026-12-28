import { distanceVec3, setVec3, type Vec3, vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { ForestChunk, RockInstance, StumpInstance } from "../types/ForestChunk";
import type { WebSite } from "../types/WebSite";
import {
	barkRadius,
	clearInTrees,
	clearOfStub,
	clearOfStubWood,
	clearOfStump,
	clearOfTrailFeatures,
	type TreeSeat,
	trunkCentreAt,
} from "./clearance";
import { treeFormOf } from "./treeForms";
import { guardReach, webGuards } from "./webSite";

// No trunk reaches further than this from its foot at the height of a web, bark and lean included.
const trunkStray = 2;

// Whether a web keeps clear of everything in the chunks but the trunk and the stub it hangs from: trunks, branches,
// other stubs and their twigs, rocks, stumps and trail features. Spheres around its guards cover all of it.
export function webStandsClear(chunks: readonly ForestChunk[], web: Readonly<WebSite>): boolean {
	const { hub } = web;
	const radius = guardReach + web.clearance;
	const reach = Math.max(...web.ends.map((end) => distanceVec3(end, hub))) + guardReach + radius;
	const seat: TreeSeat = { kind: AnchorKind.Web, tree: web.tree };
	const guards = webGuards(web);
	return chunks.every((chunk) => {
		// One sphere around the whole web rules out nearly everything before its guards are checked.
		const near = {
			trees: chunk.trees.filter((tree) => !clearInTrees({ trees: [tree] }, hub, reach, seat)),
			rocks: chunk.rocks.filter((rock) => !clearOfRock(rock, hub, reach)),
			stumps: chunk.stumps.filter((stump) => !sphereClearOfStump(stump, hub, reach)),
			perches: chunk.perches.filter((perch) => perch !== web.perch && !clearOfStub(perch, hub, reach)),
		};
		const clearOfTrail = clearOfTrailFeatures(chunk, hub.x, hub.z, reach);
		return guards.every((guard) =>
			clearInTrees(near, guard, radius, seat)
			&& (clearOfTrail || clearOfTrailFeatures(chunk, guard.x, guard.z, radius))
			&& near.rocks.every((rock) => clearOfRock(rock, guard, radius))
			&& near.stumps.every((stump) => sphereClearOfStump(stump, guard, radius))
			&& near.perches.every((perch) => clearOfStub(perch, guard, radius)));
	});
}

function clearOfRock(rock: RockInstance, point: Vec3, radius: number): boolean {
	return distanceVec3(point, rock) >= rock.size + radius;
}

function sphereClearOfStump(stump: StumpInstance, point: Vec3, radius: number): boolean {
	return clearOfStump(stump, point.x, point.z, radius, point.y - radius);
}

// How far apart the points checked along a line of sight are.
const sightStep = 0.08;

const sightPoint = vec3();
const trunkAt = vec3();

// Whether no trunk or stub lies within a radius of the line from an eye to a web's hub. Thinner branches, twigs and
// leaves do not count.
export function webInClearView(chunks: readonly ForestChunk[], eye: Vec3, web: Readonly<WebSite>, radius: number): boolean {
	return inClearView(chunks, eye, web.hub, radius);
}

// Whether no trunk or stub lies within a radius of the line from an eye to a point.
export function inClearView(chunks: readonly ForestChunk[], eye: Vec3, target: Vec3, radius: number): boolean {
	const steps = Math.ceil(distanceVec3(eye, target) / sightStep);
	for (let step = 0; step <= steps; step++) {
		const share = step / steps;
		setVec3(
			sightPoint,
			eye.x + (target.x - eye.x) * share,
			eye.y + (target.y - eye.y) * share,
			eye.z + (target.z - eye.z) * share,
		);
		for (const chunk of chunks) {
			if (!clearOfSolidWood(chunk, sightPoint, radius))
				return false;
		}
	}
	return true;
}

function clearOfSolidWood(chunk: ForestChunk, point: Vec3, radius: number): boolean {
	for (const tree of chunk.trees) {
		if (Math.abs(point.x - tree.x) > trunkStray || Math.abs(point.z - tree.z) > trunkStray)
			continue;

		const form = treeFormOf(tree);
		const height = Math.max(0, point.y - tree.y);
		trunkCentreAt(tree, form, height, trunkAt);
		if (Math.hypot(point.x - trunkAt.x, point.z - trunkAt.z) < barkRadius(tree, form, height) + radius)
			return false;
	}
	for (const perch of chunk.perches) {
		if (Math.abs(point.x - perch.x) > perch.length || Math.abs(point.z - perch.z) > perch.length)
			continue;

		if (!clearOfStubWood(perch, point, radius))
			return false;
	}
	return true;
}
