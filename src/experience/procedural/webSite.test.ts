import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { emptyChunk, generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { distanceVec3, type Vec3, vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import type { WebSite } from "../types/WebSite";
import { perchSightBack } from "./treeSpots";
import { inClearView, webStandsClear } from "./webClearance";
import { guardReach, toWebSpace, webGuards } from "./webSite";

const worldSeed = 11;
const ground = testGround(23);
const { web: settings } = defaultConfig.discoveries;
const chunks = Array.from({ length: 6 }, (_, index) => generateBareChunk(index + 1, worldSeed, ground, defaultConfig));
const anchors = chunks.flatMap((chunk) => chunk.anchors.filter(({ kind }) => kind === AnchorKind.Web));
const webs = anchors.flatMap(({ web }) => (web ? [web] : []));

function firstWeb(): WebSite {
	const web = webs[0];
	if (!web)
		throw new Error("No web was placed.");

	return web;
}

function withoutWebs(chunk: ForestChunk): ForestChunk {
	return { ...chunk, anchors: chunk.anchors.filter(({ kind }) => kind !== AnchorKind.Web) };
}

// A point part of the way from one to another.
function partWay(from: Vec3, to: Vec3, share: number): Vec3 {
	return vec3(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share, from.z + (to.z - from.z) * share);
}

describe("web anchors", () => {
	it("give every web a hub, a size within the settings and the room it was found with", () => {
		expect(webs.length).toBeGreaterThan(50);
		expect(webs).toHaveLength(anchors.length);
		for (const [index, web] of webs.entries()) {
			const anchor = anchors[index];
			expect(anchor).toMatchObject({ x: web.hub.x, y: web.hub.y, z: web.hub.z, facing: web.facing, tree: web.tree });
			expect(web.radius).toBeGreaterThanOrEqual(settings.radiusMin - 1e-3);
			expect(web.radius).toBeLessThanOrEqual(settings.radiusMax + 1e-3);
		}
	});

	it("are the same each time a chunk is generated", () => {
		const again = generateBareChunk(chunks[0]?.index ?? 0, worldSeed, ground, defaultConfig);

		expect(again).toEqual(chunks[0]);
	});

	it("change nothing else in the chunk", () => {
		const none = withConfig({ discoveries: { web: { radiusMin: 0.8, radiusMax: 0.8 } } });

		for (const chunk of chunks.slice(0, 3)) {
			const bare = generateBareChunk(chunk.index, worldSeed, ground, none);
			expect(bare.anchors.some(({ kind }) => kind === AnchorKind.Web)).toBe(false);
			expect(withoutWebs(chunk)).toEqual(bare);
		}
	});

	it("keep every thread that holds a web up clear of the trail and above the ground", () => {
		for (const { hub, ends, tree } of webs) {
			for (const end of ends) {
				const middle = partWay(hub, end, 0.5);
				for (const { x, z } of [end, middle]) {
					const fromTrail = ground.trail.distanceTo(x, z, tree.along - 40, tree.along + 40);
					expect(fromTrail).toBeGreaterThan(settings.trailClearance - 0.1);
				}
				expect(end.y - ground.terrain.heightAt(tree.x, tree.z)).toBeGreaterThan(settings.groundClearance - 0.2);
			}
		}
	});

	it("face a visitor coming along the trail", () => {
		for (const { along, x, z, facing } of anchors) {
			const sight = ground.trail.sample(along - perchSightBack, { x: 0, z: 0, heading: 0 });
			const towards = ((sight.x - x) * Math.cos(facing) - (sight.z - z) * Math.sin(facing)) / Math.hypot(sight.x - x, sight.z - z);

			expect(towards).toBeGreaterThan(Math.cos(0.5));
		}
	});

	it("hang each web flat and upright, with its ends in order around the hub", () => {
		for (const web of webs) {
			const ends = web.ends.map((end) => toWebSpace(web, end, vec3()));
			const turns = ends.map((end, index) => {
				const next = ends[(index + 1) % ends.length] ?? end;
				return end.z * next.y - end.y * next.z;
			});

			expect(Math.max(...ends.map(({ x }) => Math.abs(x)))).toBeLessThan(0.12);
			expect(new Set(turns.map(Math.sign)).size).toBe(1);
		}
	});
});

describe("webGuards", () => {
	it("cover every point between a web's ends", () => {
		for (const web of webs.slice(0, 30)) {
			const guards = webGuards(web);
			web.ends.forEach((end, index) => {
				const next = web.ends[(index + 1) % web.ends.length] ?? end;
				for (const along of [0, 0.3, 0.7]) {
					for (const out of [0.1, 0.5, 1]) {
						const spoke = partWay(web.hub, partWay(end, next, along), out);
						// The guards lie in the web's plane, and an end on a bent stub lies a little out of it.
						const flat = toWebSpace(web, spoke, vec3());
						const inPlane = vec3(
							spoke.x - Math.cos(web.facing) * flat.x,
							spoke.y,
							spoke.z + Math.sin(web.facing) * flat.x,
						);
						expect(Math.min(...guards.map((guard) => distanceVec3(guard, inPlane)))).toBeLessThanOrEqual(guardReach + 1e-6);
					}
				}
			});
		}
	});
});

describe("webStandsClear", () => {
	const web = firstWeb();
	const { hub } = web;
	const alone = emptyChunk(0, { trees: [web.tree], perches: [web.perch] });
	const standsClear = (contents: Partial<ForestChunk>): boolean => webStandsClear([alone, emptyChunk(1, contents)], web);

	it("lets a web touch only the trunk and the stub it hangs from", () => {
		expect(standsClear({})).toBe(true);
	});

	it("rejects a web with another tree's trunk through it, even from the next chunk", () => {
		const trunk = { ...web.tree, x: hub.x, z: hub.z, leanX: 0, leanZ: 0 };

		expect(standsClear({ trees: [trunk] })).toBe(false);
		expect(standsClear({ trees: [{ ...trunk, x: hub.x + 30 }] })).toBe(true);
	});

	it("rejects a web near another stub", () => {
		const below = (drop: number) => ({ ...web.perch, x: hub.x, y: hub.y - drop, z: hub.z, pitch: 0 });
		const lowest = Math.min(...web.ends.map(({ y }) => y));
		const radius = guardReach + web.clearance;
		const clear = hub.y - lowest + radius + web.perch.radius * 8;

		expect(standsClear({ perches: [below(0)] })).toBe(false);
		expect(standsClear({ perches: [below(clear)] })).toBe(true);
		const inFront = { x: hub.x + Math.cos(web.facing) * 3, z: hub.z - Math.sin(web.facing) * 3 };
		expect(standsClear({ perches: [{ ...below(0), ...inFront }] })).toBe(true);
	});

	it("rejects a web that a rock, a stump or a marker post reaches", () => {
		const rock = { x: hub.x, y: hub.y - 0.4, z: hub.z, size: 0.5, squash: 1, rotation: 0, form: 0, tint: 0 };
		const stump = { x: hub.x, y: hub.y - 1, z: hub.z, along: 0, radius: 0.3, height: 1.1, rotation: 0, tint: 0 };
		const post = { x: hub.x, y: hub.y, z: hub.z, yaw: 0, pitch: 0, roll: 0, length: 0.1, height: 1, width: 0.1, tint: 0 };
		const below = hub.y - 5;

		expect(standsClear({ rocks: [rock] })).toBe(false);
		expect(standsClear({ rocks: [{ ...rock, y: below }] })).toBe(true);
		expect(standsClear({ stumps: [stump] })).toBe(false);
		expect(standsClear({ stumps: [{ ...stump, y: below }] })).toBe(true);
		expect(standsClear({ markerPosts: [post] })).toBe(false);
	});
});

describe("inClearView", () => {
	it("allows for a stub's bend, as everything else that keeps clear of a stub does", () => {
		const { perch } = firstWeb();
		const level = { ...perch, x: 0, y: 2, z: 0, yaw: 0, pitch: 0 };
		const chunks = [emptyChunk(0, { perches: [level] })];
		const isClear = (above: number): boolean =>
			inClearView(chunks, vec3(0, level.y + above, 3), vec3(0, level.y + above, -3), 0);

		expect(isClear(level.radius * 1.5)).toBe(false);
		expect(isClear(level.radius * 3)).toBe(true);
	});
});
