import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { vec3 } from "../shared/vec3";
import type { WebSite } from "../types/WebSite";
import { spinWeb, type WebNode, type WebThread, webThreadLimit } from "./orbWeb";
import { toWebSpace } from "./webSite";

const settings = defaultConfig.discoveries.web;
const webs = generateBareChunk(2, 11, testGround(23), defaultConfig).anchors.flatMap(({ web }) => (web ? [web] : []));
const feet = [
	{ y: -0.08, z: -0.04 },
	{ y: -0.05, z: -0.08 },
	{ y: 0.02, z: -0.09 },
	{ y: 0.08, z: -0.05 },
	{ y: -0.08, z: 0.04 },
	{ y: -0.05, z: 0.08 },
	{ y: 0.02, z: 0.09 },
	{ y: 0.08, z: 0.05 },
];

function firstWeb(): WebSite {
	const web = webs[0];
	if (!web)
		throw new Error("No web was placed.");

	return web;
}

function key({ x, y, z }: WebNode): string {
	return [x, y, z].map((value) => value.toFixed(6)).join();
}

// The distance in the web's plane from a point to a thread.
function distanceToThread({ start, end }: WebThread, y: number, z: number): number {
	const dy = end.y - start.y;
	const dz = end.z - start.z;
	const lengthSquared = dy * dy + dz * dz;
	const along = lengthSquared === 0 ? 0 : ((y - start.y) * dy + (z - start.z) * dz) / lengthSquared;
	const share = Math.min(1, Math.max(0, along));
	return Math.hypot(y - start.y - dy * share, z - start.z - dz * share);
}

describe("spinWeb", () => {
	it("gives the same web for the same seed and a different one for another", () => {
		const web = firstWeb();

		expect(spinWeb(web, feet, settings)).toEqual(spinWeb(web, feet, settings));
		expect(spinWeb({ ...web, seed: web.seed + 1 }, feet, settings)).not.toEqual(spinWeb(web, feet, settings));
	});

	it("ties a thread to each of the web's ends, which never move with the web", () => {
		for (const web of webs) {
			const nodes = spinWeb(web, feet, settings).flatMap(({ start, end }) => [start, end]);
			for (const end of web.ends) {
				const { x, y, z } = toWebSpace(web, end, vec3());
				const tied = nodes.filter((node) => key(node) === key({ x, y, z, give: 0, sway: 0 }));

				expect(tied).toHaveLength(1);
				expect(tied[0]).toMatchObject({ give: 0, sway: end.sway });
			}
		}
	});

	it("lets the hub take all of the web's movement and everything between some of it", () => {
		const nodes = spinWeb(firstWeb(), feet, settings).flatMap(({ start, end }) => [start, end]);
		const ends = new Set(firstWeb().ends.map((end) => key({ ...toWebSpace(firstWeb(), end, vec3()), give: 0, sway: 0 })));

		for (const node of nodes) {
			expect(node.give).toBeLessThanOrEqual(1);
			expect(node.give > 0 || ends.has(key(node))).toBe(true);
			expect(node.x === 0 || ends.has(key(node))).toBe(true);
		}
		expect(nodes.filter((node) => node.give === 1).every(({ y, z }) => y === 0 && z === 0)).toBe(true);
	});

	it("runs a thread under each of the spider's feet, whatever the spider's scale", () => {
		for (const web of webs) {
			for (const scale of [0.9, 1.1]) {
				const placed = feet.map(({ y, z }) => ({ y: y * scale, z: z * scale }));
				const threads = spinWeb(web, placed, settings);
				for (const foot of placed)
					expect(Math.min(...threads.map((thread) => distanceToThread(thread, foot.y, foot.z)))).toBeLessThan(1e-6);
			}
		}
	});

	it("winds the sticky spiral outside the spider's feet and inside the frame", () => {
		const reach = Math.max(...feet.map(({ y, z }) => Math.hypot(y, z)));
		for (const web of webs) {
			const threads = spinWeb(web, feet, { ...settings, irregularity: 0 });
			const spiral = threads.slice(-Math.floor(settings.radials * 2));

			expect(spiral.length).toBeGreaterThan(0);
			for (const { start, end } of spiral) {
				expect(Math.hypot(start.y, start.z)).toBeGreaterThan(reach);
				expect(Math.hypot(end.y, end.z)).toBeLessThan(web.radius * 1.3);
			}
		}
	});

	it("stays within the buffers however fine the settings make it", () => {
		const finest = withConfig({ discoveries: { web: { radials: 48, spiralSpacing: 0.005, radiusMax: 0.8 } } });
		const large = generateBareChunk(2, 11, testGround(23), finest).anchors.flatMap(({ web }) => (web ? [web] : []));
		const counts = large.map((web) => spinWeb(web, feet, finest.discoveries.web).length);

		expect(Math.max(...counts)).toBe(webThreadLimit);
	});

	it("still spins a web with no spider on it", () => {
		expect(spinWeb(firstWeb(), [], settings).length).toBeGreaterThan(100);
	});
});
