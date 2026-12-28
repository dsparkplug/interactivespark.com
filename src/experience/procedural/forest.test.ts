import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import { shelterRadius } from "../discoveries/shelterLayout";
import { vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { CanopyInstance, ForestChunk, RootInstance, StumpInstance, TreeInstance } from "../types/ForestChunk";
import { ChunkWindow } from "./ChunkWindow";
import { barkRadius, clearOfRocks, clearOfStumps, clearOfTrunks, horizontalDistanceToLength } from "./clearance";
import { fungusLift } from "./ghostFungi";
import { stumpRadius, stumpReach } from "./stumpForm";
import type { TrailCurve } from "./TrailCurve";
import { timberCapacity, treadRockCapacity } from "./trailFeatures";
import { branchPoint, treeFormOf, treeForms, treeLocalToWorld, trunkPoint, trunkRadius } from "./treeForms";
import { perchSightBack, perchTrailClearance, perchTurnJitter } from "./treeSpots";

const config = defaultConfig;

function world(seed: number) {
	const ground = testGround(seed);
	return { trail: ground.trail, ground };
}

// The centre of a tree's trunk or a stump at a height, where a leaning trunk has moved over.
function woodCentre(host: TreeInstance | StumpInstance, y: number): { x: number; z: number } {
	if ("form" in host)
		return treeLocalToWorld(host, trunkPoint(treeFormOf(host), (y - host.y) / host.height, vec3()), vec3());
	return host;
}

// The distance from the trail's centreline to the nearest point of a stump's drawn foot.
function footEdgeFromTrail(trail: TrailCurve, stump: StumpInstance): number {
	const sides = 64;
	return Math.min(...Array.from({ length: sides }, (_, side) => {
		const angle = (side / sides) * Math.PI * 2;
		const reach = stumpRadius(stump, 0, angle);
		const x = stump.x + Math.cos(angle) * reach;
		const z = stump.z + Math.sin(angle) * reach;
		return trail.distanceTo(x, z, stump.along - 40, stump.along + 40);
	}));
}

describe("generateChunk", () => {
	it("generates the same chunk for the same seed and index", () => {
		const a = world(5);
		const b = world(5);

		expect(generateBareChunk(3, 99, a.ground, config)).toEqual(generateBareChunk(3, 99, b.ground, config));
	});

	it("generates different chunks for different indices", () => {
		const { ground } = world(5);

		const first = generateBareChunk(3, 99, ground, config);
		const second = generateBareChunk(4, 99, ground, config);

		expect(first.trees[0]).not.toEqual(second.trees[0]);
	});

	it("never exceeds the configured counts", () => {
		const { ground } = world(8);

		for (let index = 0; index < 10; index++) {
			const chunk = generateBareChunk(index, 1, ground, config);
			expect(chunk.trees.length).toBeLessThanOrEqual(config.trees.perChunk);
			expect(chunk.rocks.length).toBeLessThanOrEqual(config.rocks.perChunk + treadRockCapacity(config.singletrack));
			expect(chunk.roots.length).toBeLessThanOrEqual(config.singletrack.rootsPerChunk);
			expect(chunk.perches.length).toBeLessThanOrEqual(config.trees.perChunk * config.discoveries.perchesPerTree);
			expect(chunk.timber.length).toBeLessThanOrEqual(timberCapacity(config.singletrack, config.chunks.length));
			expect(chunk.grass.length).toBeLessThanOrEqual(config.grass.perChunk);
			expect(chunk.canopy.length).toBe(chunk.trees.length * config.trees.canopyClusters);
		}
	});

	it("keeps trees clear of the trail and apart from each other", () => {
		const { trail, ground } = world(13);
		const trailClearance = config.trees.trailClearance - 1e-6;

		for (let index = 0; index < 8; index++) {
			const chunk = generateBareChunk(index, 7, ground, config);
			for (const tree of chunk.trees)
				expect(trail.distanceTo(tree.x, tree.z, chunk.start - 40, chunk.end + 40)).toBeGreaterThanOrEqual(trailClearance);
			for (const [i, a] of chunk.trees.entries()) {
				for (const b of chunk.trees.slice(i + 1))
					expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(config.trees.minSpacing - 1e-6);
			}
		}
	});

	describe("at the shortest chunk length", () => {
		const short = withConfig({ chunks: { length: 8 } });
		let chunks: ForestChunk[] = [];

		// Both tests check the same 200 chunks. Generating them takes several seconds under coverage instrumentation.
		beforeAll(() => {
			const { ground } = world(13);
			chunks = Array.from({ length: 200 }, (_, index) => generateBareChunk(index, 7, ground, short));
		}, slowTestTimeout);

		it("keeps trees apart from the trees of every chunk behind", () => {
			let crowded = 0;

			chunks.forEach((chunk, index) => {
				for (const earlier of chunks.slice(0, index)) {
					for (const a of chunk.trees)
						crowded += earlier.trees.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < short.trees.minSpacing).length;
				}
			});

			expect(crowded).toBe(0);
		});

		it("keeps rocks clear of the flared base of every trunk, in their own chunk and the chunks either side", () => {
			const bases = chunks.map((chunk) => chunk.trees.map((tree) => ({ tree, radius: barkRadius(tree, treeFormOf(tree), 0) })));
			let rocks = 0;
			let overlapping = 0;

			chunks.forEach((chunk, index) => {
				const near = [index - 1, index, index + 1].flatMap((i) => bases[i] ?? []);
				for (const rock of chunk.rocks) {
					rocks++;
					if (near.some(({ tree, radius }) => Math.hypot(rock.x - tree.x, rock.z - tree.z) < radius + rock.size))
						overlapping++;
				}
			});

			expect(rocks).toBeGreaterThan(0);
			expect(overlapping).toBe(0);
		});
	});

	it("draws every tree within the configured girth limits", () => {
		const { ground } = world(13);
		const narrow = withConfig({ trees: { girthMin: 0.9, girthMax: 1.1 } });

		const girths = [0, 1, 2, 3].flatMap((index) => generateBareChunk(index, 7, ground, narrow).trees.map((tree) => tree.girth));

		expect(Math.min(...girths)).toBe(0.9);
		expect(Math.max(...girths)).toBe(1.1);
	});

	it("places a reasonable density of trees", () => {
		const { ground } = world(21);
		let total = 0;

		for (let index = 0; index < 10; index++)
			total += generateBareChunk(index, 3, ground, config).trees.length;

		expect(total / 10).toBeGreaterThan(config.trees.perChunk * 0.6);
	});

	it("generates discovery anchors of every kind beside the trail", () => {
		const { trail, ground } = world(17);
		const kinds = new Set<AnchorKind>();

		for (let index = 0; index < 4; index++) {
			const chunk = generateBareChunk(index, 5, ground, config);
			for (const anchor of chunk.anchors) {
				kinds.add(anchor.kind);
				expect(trail.distanceTo(anchor.x, anchor.z, chunk.start - 40, chunk.end + 40)).toBeGreaterThan(1);
			}
		}

		expect([...kinds].sort()).toEqual(Object.values(AnchorKind).sort());
	});

	it("keeps trunk and branch anchors no higher than the configured maximum", () => {
		const { ground } = world(17);
		const heights: number[] = [];

		for (let index = 0; index < 6; index++) {
			const chunk = generateBareChunk(index, 5, ground, config);
			for (const anchor of chunk.anchors) {
				const tree = anchor.tree;
				if (tree && (anchor.kind === AnchorKind.TrunkHigh || anchor.kind === AnchorKind.Branch))
					heights.push(anchor.y - ground.terrain.heightAt(tree.x, tree.z));
			}
		}

		expect(heights.length).toBeGreaterThan(0);
		expect(Math.max(...heights)).toBeLessThanOrEqual(config.discoveries.branchAnchorMaxHeight);
	});

	it("stands spots at the foot of a tree on the ground rather than in the sunk trunk's base", () => {
		const { ground } = world(17);
		const gaps: number[] = [];

		for (let index = 0; index < 6; index++) {
			const chunk = generateBareChunk(index, 5, ground, config);
			for (const anchor of chunk.anchors) {
				if (anchor.kind !== AnchorKind.TreeBase)
					continue;

				ground.setFocus(anchor.along);
				gaps.push(Math.abs(anchor.y - ground.heightAt(anchor.x, anchor.z)));
			}
		}

		expect(gaps.length).toBeGreaterThan(0);
		expect(Math.max(...gaps)).toBeLessThan(0.01);
	});

	it("keeps spots on the ground clear of trunks, rocks, stumps and dead stubs", () => {
		const { ground } = world(17);
		const clearance = config.discoveries.bodyClearance;
		let checked = 0;

		for (let index = 0; index < 6; index++) {
			const chunk = generateBareChunk(index, 5, ground, config);
			for (const anchor of chunk.anchors) {
				if (anchor.kind === AnchorKind.TrunkHigh || anchor.kind === AnchorKind.Branch || anchor.kind === AnchorKind.Web)
					continue;

				checked++;
				for (const tree of chunk.trees) {
					const bark = trunkRadius(treeFormOf(tree), 0) * tree.height * tree.girth;
					expect(Math.hypot(anchor.x - tree.x, anchor.z - tree.z)).toBeGreaterThanOrEqual(bark + clearance - 1e-6);
				}
				for (const rock of chunk.rocks)
					expect(Math.hypot(anchor.x - rock.x, anchor.z - rock.z)).toBeGreaterThanOrEqual(rock.size + clearance);
				for (const stump of chunk.stumps) {
					const towards = Math.atan2(anchor.z - stump.z, anchor.x - stump.x);
					const foot = stumpRadius(stump, 0, towards);
					expect(Math.hypot(anchor.x - stump.x, anchor.z - stump.z)).toBeGreaterThanOrEqual(foot + clearance - 1e-6);
				}
				for (const perch of chunk.perches)
					expect(horizontalDistanceToLength(perch, anchor.x, anchor.z)).toBeGreaterThanOrEqual(perch.radius + clearance - 1e-6);
			}
		}

		expect(checked).toBeGreaterThan(0);
	});

	it("gives a tree whose branches are out of reach a low perch instead", () => {
		const { ground } = world(17);
		const perching = withConfig({ discoveries: { perchShare: 1 } });
		const bare = withConfig({ discoveries: { perchShare: 0 } });

		const withPerches = generateBareChunk(2, 5, ground, perching);
		const without = generateBareChunk(2, 5, ground, bare);
		const branches = (anchors: typeof without.anchors) => anchors.filter((anchor) => anchor.kind === AnchorKind.Branch).length;

		expect(without.perches).toHaveLength(0);
		expect(withPerches.perches.length).toBeGreaterThan(0);
		expect(branches(withPerches.anchors)).toBe(branches(without.anchors) + withPerches.perches.length);
	});

	it("turns each perch square to the view from back along the trail and records its direction on the anchor", () => {
		const { ground } = world(17);
		const perching = withConfig({ discoveries: { perchShare: 1 } });

		const chunk = generateBareChunk(2, 5, ground, perching);

		const perched = chunk.anchors.filter((anchor) =>
			anchor.kind === AnchorKind.Branch && chunk.perches.some((perch) => perch.yaw === anchor.branch?.yaw));
		expect(perched).toHaveLength(chunk.perches.length);
		for (const { tree, branch } of perched) {
			const sight = ground.trail.sample((tree?.along ?? 0) - perchSightBack, { x: 0, z: 0, heading: 0 });
			const towardsX = sight.x - (tree?.x ?? 0);
			const towardsZ = sight.z - (tree?.z ?? 0);
			const yaw = branch?.yaw ?? 0;
			const across = (Math.cos(yaw) * towardsX - Math.sin(yaw) * towardsZ) / Math.hypot(towardsX, towardsZ);
			expect(Math.abs(across)).toBeLessThan(Math.sin(perchTurnJitter) + 0.01);
		}
	});

	it("keeps the tip of every perch clear of the trail", () => {
		const { ground } = world(17);
		const perching = withConfig({ discoveries: { perchShare: 1 } });

		const chunk = generateBareChunk(2, 5, ground, perching);

		expect(chunk.perches.length).toBeGreaterThan(0);
		for (const perch of chunk.perches) {
			const half = perch.length / 2;
			const tipX = perch.x + Math.cos(perch.yaw) * Math.cos(perch.pitch) * half;
			const tipZ = perch.z - Math.sin(perch.yaw) * Math.cos(perch.pitch) * half;
			expect(ground.trail.distanceTo(tipX, tipZ, -100, 400)).toBeGreaterThanOrEqual(perchTrailClearance - 0.001);
		}
	});

	// Whether a spot lies on a stub: within the stub's length along it and within its radius of its middle line.
	function sitsOn(spot: { x: number; y: number; z: number }, stub: RootInstance): boolean {
		const dx = Math.cos(stub.yaw) * Math.cos(stub.pitch);
		const dy = Math.sin(stub.pitch);
		const dz = -Math.sin(stub.yaw) * Math.cos(stub.pitch);
		const ox = spot.x - stub.x;
		const oy = spot.y - stub.y;
		const oz = spot.z - stub.z;
		const along = ox * dx + oy * dy + oz * dz;
		const across = Math.hypot(ox - along * dx, oy - along * dy, oz - along * dz);
		return Math.abs(along) <= stub.length / 2 && across <= stub.radius;
	}

	it("gives a tree with two stubs one low and one high, turned to opposite sides of the trail, unless a branch is in the way", () => {
		const { ground } = world(17);
		const perching = withConfig({ discoveries: { perchShare: 1, perchesPerTree: 2 } });
		const turnOf = (anchor: { facing: number; branch?: { yaw: number } }) => {
			const yaw = anchor.branch?.yaw ?? 0;
			return Math.atan2(Math.sin(yaw - anchor.facing), Math.cos(yaw - anchor.facing));
		};

		const chunk = generateBareChunk(2, 5, ground, perching);

		const seats = chunk.perches.map((perch) =>
			chunk.anchors.filter((anchor) => anchor.kind === AnchorKind.Branch && sitsOn(anchor, perch)));
		const stubs = seats.flat();
		const stubbed = chunk.trees.filter((tree) => stubs.some((anchor) => anchor.tree === tree));
		const counts = stubbed.map((tree) => stubs.filter((anchor) => anchor.tree === tree).length);
		const pairs = stubbed.flatMap((tree) => {
			const [low, high] = stubs.filter((anchor) => anchor.tree === tree);
			return low && high ? [{ low, high }] : [];
		});
		expect(seats.map((on) => on.length)).toEqual(chunk.perches.map(() => 1));
		expect(stubbed.length).toBeGreaterThan(chunk.trees.length / 2);
		expect(Math.max(...counts)).toBe(2);
		expect(pairs.length).toBeGreaterThan(stubbed.length * 0.8);
		for (const { low, high } of pairs) {
			expect(low.y).toBeLessThan(high.y);
			expect(Math.sign(turnOf(low))).toBe(-Math.sign(turnOf(high)));
		}
	});

	it("grows ghost fungi on roughly the configured share of trees", () => {
		const { ground } = world(3);
		let trees = 0;
		let clusters = 0;

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			const onStump = (x: number, z: number) =>
				chunk.stumps.some((stump) => Math.hypot(x - stump.x, z - stump.z) < stumpReach(stump) + 0.05);
			trees += chunk.trees.length;
			clusters += chunk.fungusPools.filter((pool) => !onStump(pool.x, pool.z)).length;
		}

		const share = clusters / trees;
		expect(share).toBeGreaterThan(config.ambient.fungusShare * 0.5);
		expect(share).toBeLessThan(config.ambient.fungusShare * 1.5);
	});

	it("gives each ghost fungus cluster its own number of caps within the configured range", () => {
		const { ground } = world(3);
		const sizes: number[] = [];

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			const caps = new Map<number, number>();
			for (const fungus of chunk.fungi)
				caps.set(fungus.phase, (caps.get(fungus.phase) ?? 0) + 1);
			sizes.push(...caps.values());
		}

		expect(Math.min(...sizes)).toBeGreaterThanOrEqual(1);
		expect(Math.max(...sizes)).toBeLessThanOrEqual(config.ambient.fungusPerClusterMax);
		expect(new Set(sizes).size).toBeGreaterThan(3);
	});

	it("gathers each ghost fungus cluster on one side of its wood, breathing in step with its pool of light", () => {
		const { ground } = world(3);
		const strays: number[] = [];
		let fungi = 0;

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			for (const fungus of chunk.fungi) {
				fungi++;
				const pool = chunk.fungusPools.find((candidate) => candidate.phase === fungus.phase);
				if (!pool) {
					strays.push(Infinity);
					continue;
				}

				const facing = -pool.rotation;
				const hosts: (TreeInstance | StumpInstance)[] = [...chunk.trees, ...chunk.stumps];
				const fromPool = (host: TreeInstance | StumpInstance) => Math.hypot(host.x - pool.x, host.z - pool.z);
				const host = hosts.reduce((nearest, candidate) => (fromPool(candidate) < fromPool(nearest) ? candidate : nearest));
				const centre = woodCentre(host, fungus.y);
				const angle = Math.atan2(fungus.z - centre.z, fungus.x - centre.x);
				const apart = Math.abs(Math.atan2(Math.sin(angle - facing), Math.cos(angle - facing)));
				if (apart > 0.31)
					strays.push(apart);
			}
		}

		expect(fungi).toBeGreaterThan(100);
		expect(strays).toEqual([]);
	});

	it("casts one pool of light for each ghost fungus cluster", () => {
		const { ground } = world(3);
		let clusters = 0;
		let pools = 0;

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			clusters += new Set(chunk.fungi.map((fungus) => fungus.phase)).size;
			pools += chunk.fungusPools.length;
		}

		expect(clusters).toBeGreaterThan(10);
		expect(pools).toBe(clusters);
	});

	it("stands stumps clear of the trail, and of the trunks, rocks and other stumps of their own chunk", () => {
		const { ground } = world(3);
		const crowded: number[] = [];
		const edges: number[] = [];

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			chunk.stumps.forEach((stump, i) => {
				const foot = stumpReach(stump);
				const others = chunk.stumps.filter((_, j) => j !== i);
				const clear = clearOfTrunks(chunk.trees, stump.x, stump.z, foot)
					&& clearOfRocks(chunk.rocks, stump.x, stump.z, foot)
					&& clearOfStumps(others, stump.x, stump.z, foot);
				const edge = footEdgeFromTrail(ground.trail, stump);
				edges.push(edge);
				if (!clear || edge < config.stumps.trailClearance - 1e-6)
					crowded.push(edge);
			});
		}

		expect(edges.length).toBeGreaterThan(20);
		expect(crowded).toEqual([]);
	});

	it("puts spots on the ground and in clearings within their own ranges of the trail, in the share asked for", () => {
		const set = withConfig({
			discoveries: { groundTrailNear: 3, groundTrailFar: 5, clearingTrailNear: 8, clearingTrailFar: 9, clearingShare: 0.5 },
		});
		const ground = testGround(7, set);
		const anchors = Array.from({ length: 10 }, (_, index) => generateBareChunk(index, 9, ground, set)).flatMap((chunk) => chunk.anchors);
		const distances = (kind: AnchorKind): number[] => anchors.filter((spot) => spot.kind === kind).map(({ fromTrail }) => fromTrail);

		const onGround = distances(AnchorKind.Ground);
		const inClearings = distances(AnchorKind.Clearing);

		expect(Math.min(...onGround)).toBeGreaterThanOrEqual(3);
		expect(Math.max(...onGround)).toBeLessThanOrEqual(5);
		expect(Math.min(...inClearings)).toBeGreaterThanOrEqual(8);
		expect(Math.max(...inClearings)).toBeLessThanOrEqual(9);
		expect(inClearings.length / (onGround.length + inClearings.length)).toBeGreaterThan(0.35);
		expect(inClearings.length / (onGround.length + inClearings.length)).toBeLessThan(0.65);
	});

	// A tightly winding trail brings stumps far out on one bend close to the trees of another.
	it("keeps stumps spread far from the trail clear of the trunks of every chunk", () => {
		const spread = withConfig({
			terrain: { windingAmount: 1.6, windingFrequency: 0.1 },
			trees: { perChunk: 80 },
			stumps: { perChunk: 20, maxLateral: 60 },
		});
		const ground = testGround(7, spread);
		const chunks = Array.from({ length: 20 }, (_, index) => generateBareChunk(index, 9, ground, spread));
		const trees = chunks.flatMap((chunk) => chunk.trees);

		const stumps = chunks.flatMap((chunk) => chunk.stumps);
		const crowded = stumps.filter((stump) => !clearOfTrunks(trees, stump.x, stump.z, stumpReach(stump)));

		expect(stumps.length).toBeGreaterThan(300);
		expect(crowded).toEqual([]);
	}, slowTestTimeout);

	it("lets a stump's foot come as close to the trail as its clearance", { timeout: slowTestTimeout }, () => {
		const crowded = withConfig({ stumps: { perChunk: 20 } });
		const ground = testGround(3, crowded);

		const edges = Array.from({ length: 20 }, (_, index) => generateBareChunk(index, 9, ground, crowded))
			.flatMap((chunk) => chunk.stumps.map((stump) => footEdgeFromTrail(ground.trail, stump)));

		expect(edges.length).toBeGreaterThan(200);
		expect(Math.min(...edges)).toBeGreaterThanOrEqual(crowded.stumps.trailClearance - 1e-6);
		expect(Math.min(...edges)).toBeLessThan(crowded.stumps.trailClearance + 0.1);
	});

	it("grows ghost fungi on roughly the configured share of stumps", { timeout: slowTestTimeout }, () => {
		const { ground } = world(3);
		let stumps = 0;
		let hosts = 0;

		for (let index = 0; index < 40; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			stumps += chunk.stumps.length;
			hosts += chunk.stumps.filter((stump) =>
				chunk.fungi.some((fungus) => Math.hypot(fungus.x - stump.x, fungus.z - stump.z) < stumpReach(stump) + 0.15)).length;
		}

		expect(hosts / stumps).toBeGreaterThan(config.stumps.fungusShare * 0.5);
		expect(hosts / stumps).toBeLessThan(config.stumps.fungusShare * 1.5);
	});

	it("grows ghost fungi outside rocks", () => {
		const { ground } = world(3);
		let fungi = 0;
		let inside = 0;

		for (let index = 0; index < 20; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			for (const fungus of chunk.fungi) {
				fungi++;
				if (chunk.rocks.some((rock) => Math.hypot(fungus.x - rock.x, fungus.z - rock.z) < rock.size))
					inside++;
			}
		}

		expect(fungi).toBeGreaterThan(100);
		expect(inside).toBe(0);
	});

	it("keeps ghost fungi and vermilion grisettes off every spot on the ground, and out of the bus shelters", { timeout: slowTestTimeout }, () => {
		const { ground } = world(3);
		const { bodyClearance } = config.discoveries;
		const inTheWay: number[] = [];
		let shelters = 0;
		let checked = 0;

		for (let index = 0; index < 40; index++) {
			const chunk = generateBareChunk(index, 9, ground, config);
			const growing = [...chunk.fungi.map(({ x, z, size }) => ({ x, z, size })), ...chunk.mushrooms.map(({ x, z }) => ({ x, z, size: 0 }))];
			for (const anchor of chunk.anchors) {
				if (anchor.kind === AnchorKind.TrunkHigh || anchor.kind === AnchorKind.Branch || anchor.kind === AnchorKind.Web)
					continue;

				const isShelter = anchor.kind === AnchorKind.Roadside;
				if (isShelter)
					shelters++;
				for (const { x, z, size } of growing) {
					checked++;
					const gap = Math.hypot(x - anchor.x, z - anchor.z) - size;
					if (gap < (isShelter ? shelterRadius : bodyClearance))
						inTheWay.push(gap);
				}
			}
		}

		expect(shelters).toBeGreaterThan(0);
		expect(checked).toBeGreaterThan(1000);
		expect(inTheWay).toEqual([]);
	});

	it("stands ghost fungi and vermilion grisettes on the ground the trail cuts, even beside a boardwalk", { timeout: slowTestTimeout }, () => {
		const boardwalks = withConfig({ singletrack: { bridgeChance: 1 } });
		const ground = testGround(11, boardwalks);
		const location = { along: 0, lateral: 0 };
		const length = boardwalks.chunks.length;
		const heights: number[] = [];
		const misplaced: number[] = [];

		for (let index = 0; index < 60; index++) {
			const chunk = generateBareChunk(index, 11, ground, boardwalks);
			const drawn = (x: number, z: number): number =>
				ground.groundHeightAt(x, z, index * length - 40, (index + 1) * length + 40, location);
			for (const fungus of chunk.fungi) {
				const above = fungus.y - drawn(fungus.x, fungus.z);
				const onStump = (stump: StumpInstance) => Math.hypot(fungus.x - stump.x, fungus.z - stump.z) < stumpReach(stump) + 0.2;
				const stump = chunk.stumps.find(onStump);
				const highest = fungusLift + (stump?.height ?? 0);
				heights.push(above);
				if (above < -0.01 || above > highest + 0.01)
					misplaced.push(above);
			}
			for (const mushroom of chunk.mushrooms) {
				const above = mushroom.y - drawn(mushroom.x, mushroom.z);
				heights.push(above);
				if (Math.abs(above) > 0.01)
					misplaced.push(above);
			}
		}

		expect(heights.length).toBeGreaterThan(500);
		expect(misplaced).toEqual([]);
	});

	it("returns an empty chunk before the start of the trail", () => {
		const { ground } = world(1);

		const chunk = generateBareChunk(-1, 1, ground, config);

		expect(chunk.trees).toEqual([]);
	});
});

describe("treeFormOf", () => {
	it("throws for a form index that does not exist, rather than leaving the tree without collision", () => {
		expect(() => treeFormOf({ form: treeForms.length })).toThrow(/does not exist/);
	});
});

describe("placeCanopy", () => {
	function distanceToTree(tree: TreeInstance, canopy: CanopyInstance): number {
		const form = treeFormOf(tree);
		const local = vec3();
		const point = vec3();
		const curves = [
			...form.branches.map((branch) => (t: number) => branchPoint(form, branch, t, local)),
			() => trunkPoint(form, 1, local),
		];
		let nearest = Infinity;
		for (const curve of curves) {
			for (let step = 0; step <= 100; step++) {
				treeLocalToWorld(tree, curve(step / 100), point);
				nearest = Math.min(nearest, Math.hypot(point.x - canopy.x, point.y - canopy.y, point.z - canopy.z));
			}
		}
		return nearest;
	}

	it("hangs every leaf spray on one of its tree's branches or its crown", () => {
		const { ground } = world(21);
		const clusters = config.trees.canopyClusters;

		const chunks = [0, 1, 2, 3].map((index) => generateBareChunk(index, 7, ground, config));

		let checked = 0;
		for (const chunk of chunks) {
			chunk.trees.forEach((tree, index) => {
				for (const canopy of chunk.canopy.slice(index * clusters, (index + 1) * clusters)) {
					expect(distanceToTree(tree, canopy)).toBeLessThan(0.05);
					checked++;
				}
			});
		}

		expect(checked).toBeGreaterThan(0);
	});

	it("keeps a spray on the crown when there are fewer sprays than branches", () => {
		const { ground } = world(21);
		const sparse = withConfig({ trees: { canopyClusters: 1 } });

		const chunk = generateBareChunk(2, 7, ground, sparse);

		expect(chunk.trees.length).toBeGreaterThan(0);
		chunk.trees.forEach((tree, index) => {
			const form = treeFormOf(tree);
			const canopy = chunk.canopy[index];
			if (!canopy)
				throw new Error("Each tree should have one spray.");

			const crown = treeLocalToWorld(tree, trunkPoint(form, 1, vec3()), vec3());
			expect(Math.hypot(crown.x - canopy.x, crown.y - canopy.y, crown.z - canopy.z)).toBeLessThan(1e-9);
		});
	});

	// A quality step rebuilds the chunks on show, so anything else would change the crowns in front of the visitor.
	it("gives each tree the first of the same sprays when there are fewer sprays", () => {
		const { ground } = world(21);
		const full = config.trees.canopyClusters;
		const fewer = 5;

		const chunks = [0, 1, 2].map((index) => ({
			full: generateBareChunk(index, 7, ground, config),
			fewer: generateBareChunk(index, 7, ground, withConfig({ trees: { canopyClusters: fewer } })),
		}));

		expect(full).toBeGreaterThan(fewer);
		for (const chunk of chunks) {
			expect(chunk.fewer.trees).toEqual(chunk.full.trees);
			chunk.full.trees.forEach((_, index) => {
				const kept = chunk.full.canopy.slice(index * full, index * full + fewer);
				expect(chunk.fewer.canopy.slice(index * fewer, (index + 1) * fewer)).toEqual(kept);
			});
		}
	});
});

describe("placeMushrooms", () => {
	it("keeps the first of the same grisettes in each group when the groups are smaller", () => {
		const { ground } = world(21);
		const smaller = withConfig({ mushrooms: { perGroupMin: 1, perGroupMax: 6 } });

		const full = [0, 1, 2].flatMap((index) => generateBareChunk(index, 7, ground, config).mushrooms);
		const fewer = [0, 1, 2].flatMap((index) => generateBareChunk(index, 7, ground, smaller).mushrooms);

		expect(fewer.length).toBeGreaterThan(0);
		expect(fewer.length).toBeLessThan(full.length);
		expect(full).toEqual(expect.arrayContaining(fewer));
	});
});

describe("treeLocalToWorld", () => {
	it("matches the rendering transform built with Matrix4.compose", () => {
		const tree: TreeInstance = {
			along: 0,
			x: 3,
			y: -0.4,
			z: -12,
			height: 14,
			girth: 1.3,
			rotation: 1.1,
			leanX: 0.08,
			leanZ: -0.11,
			form: 0,
			tint: 0,
		};
		const local = vec3(0.04, 0.8, -0.02);
		const matrix = new Matrix4().compose(
			new Vector3(tree.x, tree.y, tree.z),
			new Quaternion().setFromEuler(new Euler(tree.leanX, tree.rotation, tree.leanZ, "ZXY")),
			new Vector3(tree.height * tree.girth, tree.height, tree.height * tree.girth),
		);

		const expected = new Vector3(local.x, local.y, local.z).applyMatrix4(matrix);
		const actual = treeLocalToWorld(tree, local, vec3());

		expect(actual.x).toBeCloseTo(expected.x, 6);
		expect(actual.y).toBeCloseTo(expected.y, 6);
		expect(actual.z).toBeCloseTo(expected.z, 6);
	});
});

describe("ChunkWindow", () => {
	const window = new ChunkWindow({ length: 20, ahead: 3, behind: 1 });

	it("counts the chunk the traveller is in from the start of the trail", () => {
		expect(window.currentIndex(0)).toBe(0);
		expect(window.currentIndex(45)).toBe(2);
		expect(window.slotCount).toBe(5);
	});

	it("gives any run of consecutive indices as long as the window a distinct slot each", () => {
		for (let first = -10; first < 40; first++) {
			const slots = Array.from({ length: window.slotCount }, (_, offset) => window.slotFor(first + offset));
			expect(new Set(slots).size).toBe(window.slotCount);
		}
	});

	it("gives the index a window's length ahead the same slot, so an arriving chunk takes the departing one's", () => {
		for (let index = -10; index < 40; index++)
			expect(window.slotFor(index + window.slotCount)).toBe(window.slotFor(index));
	});
});
