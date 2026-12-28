import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { emptyChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { lineCrossesColumn } from "../../test/plantColumns";
import { slowTestTimeout } from "../../test/timeouts";
import { vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import { type PlantColumn, type PlantSite, PlantSpecies } from "../types/Plants";
import { canSee, couldHoldTent, type Eye, eyeReach, eyesAlong, eyeSpacing, spotColumns } from "./discoveryViews";
import { type BareChunks, generateChunk } from "./forestChunk";
import { clearOfPlants } from "./plantViews";

// Looking along +x from the trail at a body 10 m away.
const eye: Eye = { x: 0, y: 1.15, z: 0, forwardX: 1, forwardZ: 0 };
const spot = { kind: AnchorKind.Ground, x: 10, z: 0 };
const body: PlantColumn = { x: 10, z: 0, radius: 0.5, low: 0, high: 1 };

function plant(x: number, z: number, overrides: Partial<PlantColumn> = {}): PlantSite {
	const column = { x, z, radius: 0.3, low: 0, high: 1, ...overrides };
	return { species: PlantSpecies.Lomandra, x, y: 0, z, height: 1, spread: 0.3, reach: column.radius, columns: [column] };
}

function chunkWith(...sites: PlantSite[]): ForestChunk {
	return emptyChunk(1, { plants: { clumps: [], fronds: [], sprays: [], stems: [], sites } });
}

function isClear(...sites: PlantSite[]): boolean {
	return clearOfPlants([emptyChunk(0), chunkWith(...sites)], body, spot, [eye]);
}

describe("Clearings that could hold a tent", () => {
	it("keep the tent and its campfire in view from everywhere they could be seen, so that tents stay common", () => {
		let tents = 0;
		for (const seed of [1, 7, 42]) {
			const ground = testGround(seed);
			const bareChunks: BareChunks = new Map();
			const chunks = Array.from({ length: 6 }, (_, index) => generateChunk(index, seed, ground, defaultConfig, bareChunks));
			const eyes = eyesAlong(ground, 0, 144);
			for (const chunk of chunks.slice(1, 4)) {
				for (const anchor of chunk.anchors.filter((candidate) => couldHoldTent(candidate, chunks))) {
					tents++;
					for (const target of spotColumns(anchor, chunk))
						expect(clearOfPlants(chunks, target, anchor, eyes)).toBe(true);
				}
			}
		}

		expect(tents).toBeGreaterThan(5);
	}, slowTestTimeout);
});

describe("clearOfPlants", () => {
	it("finds a plant standing in front of a discovery, in any chunk and whether or not it is drawn", () => {
		expect(isClear(plant(8, 0))).toBe(false);
	});

	it("finds one that covers only the edge of the body", () => {
		expect(isClear(plant(9, 0.75))).toBe(false);
	});

	it("allows one beside the view, behind the discovery or behind the visitor", () => {
		expect(isClear(plant(8, 1.6))).toBe(true);
		expect(isClear(plant(11.5, 0))).toBe(true);
		expect(isClear(plant(-3, 0))).toBe(true);
	});

	it("allows one low enough near the visitor to be looked over, but not the same one near the discovery", () => {
		expect(isClear(plant(2, 0, { high: 0.4 }))).toBe(true);
		expect(isClear(plant(8, 0, { high: 0.4 }))).toBe(false);
	});

	it("allows foliage hanging above the view, but not lower down", () => {
		expect(isClear(plant(5, 0, { low: 1.8, high: 5 }))).toBe(true);
		expect(isClear(plant(5, 0, { low: 1, high: 5 }))).toBe(false);
	});

	it("finds one that a visitor steering to the side would see in the way", () => {
		expect(isClear(plant(3, 0.7, { radius: 0.1 }))).toBe(false);
	});

	it("ignores the view from an eye that could not be looking at the spot", () => {
		const turned: Eye = { ...eye, forwardX: -1 };

		expect(clearOfPlants([chunkWith(plant(8, 0))], body, spot, [turned])).toBe(true);
	});

	// The eyes are closer together than the rule's and in different places, and the check uses plain lines, so it
	// shares nothing with the rule but the list of who can see what.
	it("leaves nothing in front of any spot it accepts in a real forest, and accepts some and rejects others", () => {
		let accepted = 0;
		let rejected = 0;
		for (const seed of [1, 42]) {
			const ground = testGround(seed);
			const bareChunks: BareChunks = new Map();
			const chunks = Array.from({ length: 5 }, (_, index) => generateChunk(index, seed, ground, defaultConfig, bareChunks));
			const ruleEyes = eyesAlong(ground, 0, 120);
			const eyes = eyesAlong(ground, 0.2, 119.8, [], eyeSpacing * 0.7);
			const sites = chunks.flatMap((chunk) => chunk.plants.sites);
			for (const chunk of chunks) {
				for (const [index, anchor] of chunk.anchors.entries()) {
					if (index % 4 !== 0)
						continue;

					for (const target of spotColumns(anchor, chunk)) {
						if (!clearOfPlants(chunks, target, anchor, ruleEyes)) {
							rejected++;
							continue;
						}

						accepted++;
						for (const from of eyes.filter((candidate) => canSee(candidate, anchor))) {
							const dx = target.x - from.x;
							const dz = target.z - from.z;
							const length = Math.hypot(dx, dz);
							const across = { x: -dz / length * target.radius, z: dx / length * target.radius };
							const ends = [[0, target.low], [0, target.high], [1, target.low], [-1, target.high]].map(([side = 0, y = 0]) =>
								vec3(target.x + across.x * side, y, target.z + across.z * side));
							const starts = [-1, 0, 1].map((side) =>
								vec3(from.x - from.forwardZ * eyeReach * side, from.y, from.z + from.forwardX * eyeReach * side));
							const near = sites.filter((site) => Math.hypot(site.x - from.x, site.z - from.z) < length + site.reach);
							const hidden = near.some((site) => site.columns.some((column) =>
								starts.some((start) => ends.some((end) => lineCrossesColumn(start, end, column)))));
							if (hidden)
								expect.fail(`A plant hides a ${anchor.kind} spot of seed ${seed} from ${length.toFixed(1)} m away.`);
						}
					}
				}
			}
		}

		expect(accepted).toBeGreaterThan(20);
		expect(rejected).toBeGreaterThan(20);
	}, slowTestTimeout);
});
