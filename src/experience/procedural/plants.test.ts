import { beforeAll, describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import presets from "../config/presets.json";
import type { ExperienceConfig } from "../config/schema";
import { discoveryDefinitions } from "../discoveries/definitions";
import { vec3 } from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import { AnchorKind, DiscoveryType } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import { type PlantSite, PlantSpecies } from "../types/Plants";
import { clearInTrees, clearOfRocks, clearOfStumps, clearOfTrunks } from "./clearance";
import { eyeHeight, eyeReach, spotColumns, spotRooms } from "./discoveryViews";
import { type BareChunks, generateChunk } from "./forestChunk";
import type { GroundSurface } from "./GroundSurface";
import { imageHalfWidth } from "./plantForms";
import { mostPerChunk, placePlants, rocksBeside } from "./plants";
import { createRockShape, rockFormCount, rockSurface } from "./rockForms";
import { SeededRandom } from "./seededRandom";

interface TestForest {
	seed: number;
	ground: GroundSurface;
	chunks: ForestChunk[];
}

const species = Object.values(PlantSpecies);
const grassLike = new Set([PlantSpecies.KangarooGrass, PlantSpecies.Lomandra, PlantSpecies.FlaxLily]);
const chunkCount = 6;

function forest(seed: number, config: ExperienceConfig = defaultConfig, count = chunkCount): TestForest {
	const ground = testGround(seed, config);
	const bareChunks: BareChunks = new Map();
	return { seed, ground, chunks: Array.from({ length: count }, (_, index) => generateChunk(index, seed, ground, config, bareChunks)) };
}

function sitesOf(chunks: readonly ForestChunk[], kind?: PlantSpecies): PlantSite[] {
	return chunks.flatMap((chunk) => chunk.plants.sites).filter((site) => kind === undefined || site.species === kind);
}

function fromTrail({ ground }: TestForest, x: number, z: number): number {
	return ground.trail.distanceTo(x, z, 0, (chunkCount + 1) * defaultConfig.chunks.length);
}

let forests: TestForest[] = [];

beforeAll(() => {
	forests = [1, 7, 42].map((seed) => forest(seed));
}, slowTestTimeout);

describe("Where plants grow", () => {
	it("does not depend on the order the chunks are built in or on what was kept from others", () => {
		const { seed, ground, chunks } = forest(5);
		const reversed: BareChunks = new Map();

		for (const index of [5, 3, 0])
			expect(generateChunk(index, seed, ground, defaultConfig, reversed)).toEqual(chunks[index]);
		expect(generateChunk(2, seed, ground, defaultConfig)).toEqual(chunks[2]);
	}, slowTestTimeout);

	it("changes nothing else in a chunk", () => {
		const none = withConfig({ plants: Object.fromEntries(species.map((name) => [name, { perChunk: 0 }])) });
		const ground = testGround(7);

		const { plants: _none, ...without } = generateChunk(2, 7, ground, none);
		const { plants, ...others } = generateChunk(2, 7, ground, defaultConfig);

		expect(plants.sites.length).toBeGreaterThan(0);
		expect(others).toEqual(without);
	});

	it("includes every species, with no more of any than a chunk can hold", () => {
		for (const name of species) {
			const most = mostPerChunk(defaultConfig.plants, name);
			const counts = forests.flatMap(({ chunks }) => chunks.map((chunk) => sitesOf([chunk], name).length));

			expect(Math.max(...counts), name).toBeGreaterThan(0);
			expect(Math.max(...counts), name).toBeLessThanOrEqual(most);
		}
	});

	// So a change of quality level never moves a plant, and never puts one in front of a discovery. Mushrooms differ
	// between levels, and a plant that would cover one is not drawn, so the plants drawn are compared without them.
	it("has the same plants at every quality level, and draws fewer of them at each lower level", () => {
		const levels = (["high", "medium", "low"] as const).map((level) => {
			const { chunks } = forest(7, withConfig(presets.quality[level]), 3);
			const withoutMushrooms = withConfig({ mushrooms: { groupShare: 0 } }, withConfig(presets.quality[level]));
			return { sites: sitesOf(chunks), plants: forest(7, withoutMushrooms, 3).chunks.map((chunk) => chunk.plants) };
		});
		const drawn = (index: number): Set<string> => new Set(levels[index]?.plants.flatMap(({ clumps, fronds, sprays, stems }) =>
			[...clumps, ...fronds, ...sprays, ...stems].map((piece) => JSON.stringify(piece))));
		const [high, medium, low] = [drawn(0), drawn(1), drawn(2)];

		expect(levels[1]?.sites).toEqual(levels[0]?.sites);
		expect(levels[2]?.sites).toEqual(levels[0]?.sites);
		expect([...medium].every((piece) => high.has(piece))).toBe(true);
		expect([...low].every((piece) => medium.has(piece))).toBe(true);
		expect(medium.size).toBeLessThan(high.size);
		expect(low.size).toBeLessThan(medium.size);
	}, slowTestTimeout);

	it("never hides a low plant behind a tuft of grass, drawn or not, from the nearest part of the trail", () => {
		const low = [PlantSpecies.Lomandra, PlantSpecies.FlaxLily, PlantSpecies.KangarooGrass, PlantSpecies.Everlasting];
		let checked = 0;
		for (const { ground, chunks } of forests) {
			const tufts = chunks.flatMap((chunk) => chunk.plantTufts);
			for (const { species: name, x, y, z, columns } of sitesOf(chunks).filter((site) => low.includes(site.species))) {
				// A little lower and narrower than the plant, so that rounding does not matter.
				const height = (Math.max(...columns.map(({ high }) => high)) - y) * 0.99;
				const location = { along: 0, lateral: 0 };
				ground.trail.locate(x, z, 0, (chunkCount + 1) * defaultConfig.chunks.length, location);
				const trail = ground.trail.sample(location.along, { x: 0, z: 0, heading: 0 });
				const hidden = tufts.filter((tuft) => {
					const toTrail = Math.hypot(trail.x - x, trail.z - z);
					const inFront = ((tuft.x - x) * (trail.x - x) + (tuft.z - z) * (trail.z - z)) / toTrail;
					const aside = Math.sqrt(Math.max(0, (tuft.x - x) ** 2 + (tuft.z - z) ** 2 - inFront ** 2));
					return tuft.height > height * 0.8 && inFront > 0.05 && inFront < 0.75 && aside < tuft.height * 0.2;
				});

				expect(hidden, `${name} at ${x}, ${z}`).toEqual([]);
				checked++;
			}
		}

		expect(checked).toBeGreaterThan(200);
	});

	it("checks the same tufts at every quality level, which include every one that is drawn", () => {
		const chunkAt = (level: "high" | "medium" | "low"): ForestChunk => {
			const config = withConfig(presets.quality[level]);
			return generateBareChunk(1, 7, testGround(7, config), config);
		};
		const high = chunkAt("high");

		for (const level of ["medium", "low"] as const) {
			const { grass, plantTufts } = chunkAt(level);
			expect(plantTufts).toEqual(high.plantTufts);
			expect(plantTufts.slice(0, grass.length)).toEqual(grass);
		}
		expect(high.plantTufts).toEqual(high.grass);
	});

	it("never draws a plant over a mushroom", () => {
		for (const { chunks } of forests) {
			const mushrooms = chunks.flatMap((chunk) => chunk.mushrooms);
			for (const clump of chunks.flatMap((chunk) => chunk.plants.clumps)) {
				const nearest = Math.min(...mushrooms.map(({ x, z }) => Math.hypot(x - clump.x, z - clump.z)));

				expect(nearest).toBeGreaterThan(imageHalfWidth(clump.image) * clump.height * 0.5);
			}
		}
	});

	it("keeps each plant between its nearest and furthest distances from the trail", () => {
		for (const each of forests) {
			for (const site of sitesOf(each.chunks).filter((other) => other.species !== PlantSpecies.CoralPea)) {
				const { distanceMin, distanceMax } = defaultConfig.plants[site.species];

				expect(fromTrail(each, site.x, site.z)).toBeGreaterThanOrEqual(distanceMin);
				expect(fromTrail(each, site.x, site.z)).toBeLessThanOrEqual(distanceMax + 0.01);
			}
		}
	});

	it("keeps every part of every plant off the trail, and everything the spark could reach out of its way", () => {
		const { trailClearance, sparkClearance } = defaultConfig.plants;
		for (const each of forests) {
			for (const site of sitesOf(each.chunks)) {
				for (const column of site.columns) {
					const edge = fromTrail(each, column.x, column.z) - column.radius;

					expect(edge, site.species).toBeGreaterThanOrEqual(trailClearance - 1e-6);
					if (!grassLike.has(site.species) && column.high > site.y + defaultConfig.spark.minHeight)
						expect(edge, site.species).toBeGreaterThanOrEqual(sparkClearance - 1e-6);
				}
			}
		}
	});

	it("lets the grass-like clumps grow inside the spark's clearance, as the grass does", () => {
		const { sparkClearance } = defaultConfig.plants;
		const inside = forests.flatMap((each) => sitesOf(each.chunks)
			.filter((site) => grassLike.has(site.species) && fromTrail(each, site.x, site.z) < sparkClearance));

		expect(inside.length).toBeGreaterThan(0);
	});

	it("gathers the kangaroo grass towards the trail when it has an edge bias", () => {
		const even = withConfig({ plants: { kangarooGrass: { edgeBias: 0 } } });
		const nearTrail = (each: TestForest) => sitesOf(each.chunks, PlantSpecies.KangarooGrass)
			.filter((site) => fromTrail(each, site.x, site.z) < 4).length;

		const gathered = nearTrail(forest(1));
		const spread = nearTrail(forest(1, even));

		expect(gathered).toBeGreaterThan(spread * 2);
	}, slowTestTimeout);

	it("keeps out of the spark's way everything taller than the lowest the spark is set to fly", () => {
		const minHeight = 0.05;
		const lowFlying = withConfig({ spark: { minHeight } });
		const { sparkClearance } = lowFlying.plants;
		let checked = 0;
		for (const seed of [1, 7]) {
			const each = forest(seed, lowFlying, 3);
			for (const site of sitesOf(each.chunks).filter((other) => !grassLike.has(other.species))) {
				for (const column of site.columns.filter(({ high }) => high > site.y + minHeight)) {
					expect(fromTrail(each, column.x, column.z) - column.radius, site.species).toBeGreaterThanOrEqual(sparkClearance - 1e-6);
					checked++;
				}
			}
		}

		expect(checked).toBeGreaterThan(0);
	}, slowTestTimeout);

	it("grows a group beside a rock only where the rock is far enough from the trail for the group", () => {
		const { distanceMin } = defaultConfig.plants.lomandra;
		let left = 0;
		for (const each of forests) {
			for (const chunk of each.chunks) {
				const rocks = rocksBeside(each.ground, chunk, defaultConfig.plants.lomandra);
				for (const rock of rocks)
					expect(fromTrail(each, rock.x, rock.z) - rock.size).toBeGreaterThanOrEqual(distanceMin);
				left += chunk.rocks.length - rocks.length;
			}
		}

		expect(left).toBeGreaterThan(0);
	});

	it("grows more than a third of its lomandra beside rocks", () => {
		const { groupRadius } = defaultConfig.plants.lomandra;
		// The room a group beside a rock starts from, past the rock's edge.
		const besideRock = 0.35 + groupRadius;
		let beside = 0;
		let all = 0;
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			for (const chunk of forest(seed, defaultConfig, 8).chunks) {
				for (const site of sitesOf([chunk], PlantSpecies.Lomandra)) {
					all++;
					if (chunk.rocks.some((rock) => Math.hypot(rock.x - site.x, rock.z - site.z) <= rock.size + besideRock))
						beside++;
				}
			}
		}

		expect(all).toBeGreaterThan(200);
		expect(beside / all).toBeGreaterThan(0.35);
	}, slowTestTimeout);

	it("keeps every plant out of the trunks, branches, rocks and stumps of every chunk", { timeout: slowTestTimeout }, () => {
		for (const { chunks } of forests) {
			for (const site of sitesOf(chunks)) {
				const climbs = site.species === PlantSpecies.CoralPea;
				for (const { x, z, radius, low, high } of site.columns) {
					const centre = vec3(x, (low + high) / 2, z);
					for (const chunk of chunks) {
						expect(clearInTrees(chunk, centre, radius, { kind: AnchorKind.Ground }), site.species).toBe(true);
						if (!climbs && low < site.y + 0.1) {
							expect(clearOfTrunks(chunk.trees, x, z, 0), site.species).toBe(true);
							expect(clearOfRocks(chunk.rocks, x, z, radius), site.species).toBe(true);
							expect(clearOfStumps(chunk.stumps, x, z, radius), site.species).toBe(true);
						}
					}
				}
			}
		}
	});

	it("keeps the plants in a chunk apart", () => {
		for (const { chunks } of forests) {
			for (const chunk of chunks) {
				const { sites } = chunk.plants;
				for (const [index, site] of sites.entries()) {
					const gapTo = (other: PlantSite): number =>
						Math.hypot(site.x - other.x, site.z - other.z) - site.spread - other.spread;
					const apart = sites.slice(index + 1).map(gapTo);

					expect(Math.min(Infinity, ...apart)).toBeGreaterThanOrEqual(0);
				}
			}
		}
	});

	it("grows every plant to a height within its species' range, and draws each clump at that height", () => {
		const clumpSpecies: Partial<Record<PlantImage, PlantSpecies>> = {
			[PlantImage.Lomandra]: PlantSpecies.Lomandra,
			[PlantImage.FlaxLily]: PlantSpecies.FlaxLily,
			[PlantImage.KangarooGrass]: PlantSpecies.KangarooGrass,
			[PlantImage.Everlasting]: PlantSpecies.Everlasting,
		};
		const inRange = (name: PlantSpecies, height: number): boolean =>
			height >= defaultConfig.plants[name].heightMin && height <= defaultConfig.plants[name].heightMax;
		const chunks = forests.flatMap((each) => each.chunks);
		const clumps = chunks.flatMap((chunk) => chunk.plants.clumps);

		for (const site of sitesOf(chunks))
			expect(inRange(site.species, site.height), `${site.species} ${site.height}`).toBe(true);
		for (const clump of clumps) {
			const name = clumpSpecies[clump.image];
			expect(name && inRange(name, clump.height), `${clump.image} ${clump.height}`).toBe(true);
		}
		expect(new Set(sitesOf(chunks).map((site) => site.species))).toEqual(new Set(species));
		expect(clumps.length).toBeGreaterThan(200);
	});

	// Each plant of a group stands within the group's radius of its middle, so the others of a full group are within twice
	// that of it. A group can end up smaller where some of its plants do not fit, or the chunk needs only a few more.
	it("grows the plants of each species that has groups in groups", () => {
		for (const name of species.filter((each) => defaultConfig.plants[each].groupMin >= 2)) {
			const { groupMin, groupRadius } = defaultConfig.plants[name];
			let grouped = 0;
			let all = 0;
			for (const { chunks } of forests) {
				const sites = sitesOf(chunks, name);
				for (const site of sites) {
					const others = sites.filter((other) =>
						other !== site && Math.hypot(other.x - site.x, other.z - site.z) <= groupRadius * 2);
					all++;
					if (others.length >= groupMin - 1)
						grouped++;
				}
			}

			expect(all, name).toBeGreaterThan(30);
			expect(grouped / all, name).toBeGreaterThan(0.7);
		}
	});

	it("lays every coral pea on a real rock or stump", () => {
		let found = 0;
		for (let seed = 1; seed <= 4; seed++) {
			const { ground, chunks } = forest(seed);
			const shapes = Array.from({ length: rockFormCount }, (_, form) => createRockShape(seed, form));
			for (const chunk of chunks) {
				for (const site of sitesOf([chunk], PlantSpecies.CoralPea)) {
					found++;
					const onSite = site.columns.map(({ x, z }) => ({ x, z }));
					const onStump = chunk.stumps.some((stump) => onSite.some(({ x, z }) => !clearOfStumps([stump], x, z, 0.1)));
					const onRock = chunk.rocks.some((rock) => {
						const shape = shapes[rock.form];
						const top = shape && rockSurface(rock, shape, 0, Math.PI / 2, vec3());
						const floor = ground.groundHeightAt(rock.x, rock.z, chunk.start - 12, chunk.end + 12, { along: 0, lateral: 0 });
						return top && top.y > floor
							&& onSite.some(({ x, z }) => !clearOfRocks([rock], x, z, 0));
					});

					expect(onStump || onRock).toBe(true);
				}
			}
		}

		expect(found).toBeGreaterThan(2);
	}, slowTestTimeout);
});

describe("placePlants", () => {
	it("grows the same coral peas over the other rocks when one of them has no room", () => {
		const alone = withConfig({
			plants: {
				...Object.fromEntries(species.map((kind) => [kind, { perChunk: 0 }])),
				[PlantSpecies.CoralPea]: { perChunk: 6 },
			},
		});
		const { plants, spark } = alone;
		const peasOf = (chunk: ForestChunk, ground: GroundSurface): PlantSite[] => {
			const steps = placePlants(1, new SeededRandom(chunk.seed), ground, chunk, [chunk], plants, spark.minHeight);
			let step = steps.next();
			while (!step.done)
				step = steps.next();
			return step.value.sites;
		};
		const ground = testGround(1, alone);
		let others = 0;

		for (let index = 0; index < 12; index++) {
			const chunk = generateBareChunk(index, 1, ground, alone);
			const [first, ...rest] = peasOf(chunk, ground);
			const rock = chunk.rocks.find((candidate) => first?.columns.some(({ x, z }) => !clearOfRocks([candidate], x, z, 0)));
			if (!first || !rock || rest.length === 0)
				continue;

			const cap = { x: rock.x, y: rock.y + rock.size * rock.squash, z: rock.z, size: 0.1, rotation: 0, tilt: 0, tint: 0, phase: 0 };
			const without = peasOf({ ...chunk, fungi: [...chunk.fungi, cap] }, ground);

			others += rest.length;
			expect(without).not.toContainEqual(first);
			expect(without).toEqual(expect.arrayContaining(rest));
		}

		expect(others).toBeGreaterThan(0);
	}, slowTestTimeout);
});

describe("Plants and discoveries", () => {
	it("leaves room for the largest discovery of every kind of spot", () => {
		for (const type of Object.values(DiscoveryType)) {
			const { footprint, scaleMax, trunkClearance } = defaultConfig.discoveries.types[type];
			for (const kind of discoveryDefinitions[type].kinds) {
				if (kind === AnchorKind.Web)
					continue;

				const out = kind === AnchorKind.TrunkHigh ? trunkClearance * scaleMax : 0;
				expect(footprint * scaleMax + out, `${type} on ${kind}`).toBeLessThanOrEqual(spotRooms[kind].radius);
			}
		}
	});

	it("looks from where the camera can be", () => {
		const { cameraHeight, steerStrength, parallax } = defaultConfig.travel;

		expect(eyeHeight).toBe(cameraHeight);
		expect(eyeReach).toBeGreaterThanOrEqual(steerStrength + parallax - 1e-9);
	});

	it("never puts a plant where a discovery, a web or a campfire can be", () => {
		for (const { chunks } of forests) {
			const columns = sitesOf(chunks).flatMap((site) => site.columns);
			for (const chunk of chunks) {
				for (const spot of chunk.anchors.flatMap((anchor) => spotColumns(anchor, chunk))) {
					const touching = columns.filter((column) => column.low < spot.high && column.high > spot.low
						&& Math.hypot(column.x - spot.x, column.z - spot.z) < column.radius + spot.radius);

					expect(touching).toEqual([]);
				}
			}
		}
	});

});
