import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { emptyChunk, generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { shelterRadius } from "../discoveries/shelterLayout";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk, RockInstance } from "../types/ForestChunk";
import { shelterStandsClear } from "./shelterSite";

const worldSeed = 5;
const ground = testGround(17);
const { busShelter: settings } = defaultConfig.discoveries;
const chunks = Array.from({ length: 12 }, (_, index) => generateBareChunk(index + 1, worldSeed, ground, defaultConfig));

function sitesIn(chunk: ForestChunk): DiscoveryAnchor[] {
	return chunk.anchors.filter(({ kind }) => kind === AnchorKind.Roadside);
}

const sites = chunks.flatMap(sitesIn);

function withoutSites(chunk: ForestChunk): ForestChunk {
	return { ...chunk, anchors: chunk.anchors.filter(({ kind }) => kind !== AnchorKind.Roadside) };
}

function rockAt(x: number, y: number, z: number): RockInstance {
	return { x, y, z, size: 0.4, squash: 1, rotation: 0, form: 0, tint: 0 };
}

describe("bus shelter sites", () => {
	it("are found in most chunks, one at most in each", () => {
		const counts = chunks.map((chunk) => sitesIn(chunk).length);

		expect(Math.max(...counts)).toBe(1);
		expect(sites.length).toBeGreaterThanOrEqual(chunks.length * 0.6);
	});

	it("are the same each time a chunk is generated", () => {
		const again = generateBareChunk(chunks[0]?.index ?? 0, worldSeed, ground, defaultConfig);

		expect(again).toEqual(chunks[0]);
	});

	it("change nothing else in the chunk", () => {
		const none = withConfig({ discoveries: { busShelter: { attempts: 0 } } });

		for (const chunk of chunks.slice(0, 3)) {
			const bare = generateBareChunk(chunk.index, worldSeed, ground, none);
			expect(sitesIn(bare)).toHaveLength(0);
			expect(withoutSites(chunk)).toEqual(bare);
		}
	});

	it("keep the whole wall between the near and far distances from the trail", () => {
		for (const site of sites) {
			const centre = ground.trail.distanceTo(site.x, site.z, site.along - 40, site.along + 40);
			expect(centre - shelterRadius).toBeGreaterThanOrEqual(settings.trailNear - 1e-6);
			expect(site.fromTrail - shelterRadius).toBeLessThanOrEqual(settings.trailFar + 1e-6);
		}
	});

	it("face the trail", () => {
		const sample = { x: 0, z: 0, heading: 0 };
		for (const site of sites) {
			ground.trail.sample(site.along, sample);
			const towards = { x: sample.x - site.x, z: sample.z - site.z };
			const length = Math.hypot(towards.x, towards.z);
			const facingX = Math.cos(site.facing);
			const facingZ = -Math.sin(site.facing);
			expect((towards.x * facingX + towards.z * facingZ) / length).toBeCloseTo(1, 6);
		}
	});

	// The ground is found against the stretch of trail beside the shelter, not one that winds back past it.
	it("stand on ground that rises or falls no more than the wall is sunk", () => {
		const location = { along: 0, lateral: 0 };
		for (const site of sites) {
			for (let point = 0; point < 16; point++) {
				const angle = (point / 16) * Math.PI * 2;
				const x = site.x + Math.cos(angle) * shelterRadius;
				const z = site.z + Math.sin(angle) * shelterRadius;
				const height = ground.groundHeightAt(x, z, site.along - 40, site.along + 40, location);
				expect(Math.abs(height - site.y)).toBeLessThanOrEqual(settings.maxFall + 0.02);
			}
		}
	});

	it("keep clear of everything in their own chunk", () => {
		for (const chunk of chunks) {
			for (const site of sitesIn(chunk))
				expect(shelterStandsClear([chunk], site.x, site.y, site.z, settings.margin)).toBe(true);
		}
	});
});

describe("shelterStandsClear", () => {
	it("refuses a shelter with a rock against its wall", () => {
		const touching = emptyChunk(0, { rocks: [rockAt(shelterRadius + 0.2, 0, 0)] });

		expect(shelterStandsClear([touching], 0, 0, 0, 0.3)).toBe(false);
	});

	it("accepts a shelter with the rock beyond its margin", () => {
		const apart = emptyChunk(0, { rocks: [rockAt(shelterRadius + 0.75, 0, 0)] });

		expect(shelterStandsClear([apart], 0, 0, 0, 0.3)).toBe(true);
	});

	it("refuses a shelter that something in a neighbouring chunk stands in", () => {
		const own = emptyChunk(0);
		const beside = emptyChunk(1, { rocks: [rockAt(0, 0, 0.5)] });

		expect(shelterStandsClear([own, beside], 0, 0, 0, 0.3)).toBe(false);
	});
});
