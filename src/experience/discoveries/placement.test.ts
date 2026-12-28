import { describe, expect, it } from "vitest";
import { eagerConfig } from "../../test/configs";
import { treeAnimals, typesOn } from "../../test/discoveryTypes";
import { activeChunks, emptyChunk } from "../../test/forestChunks";
import { runUntil } from "../../test/frames";
import { travelThenPause } from "../../test/guideSpark";
import { slowTestTimeout } from "../../test/timeouts";
import { openTorchBand } from "../../test/torchBand";
import { barkRadius, horizontalDistanceToLength } from "../procedural/clearance";
import type { Eye } from "../procedural/discoveryViews";
import { SeededRandom } from "../procedural/seededRandom";
import { branchRadius, branchTip, treeFormOf, treeLocalToWorld, trunkPoint } from "../procedural/treeForms";
import { vec3 } from "../shared/vec3";
import { Simulation } from "../simulation/Simulation";
import { type ActiveDiscovery, AnchorKind, type DiscoveryAnchor, DiscoveryType } from "../types/Discovery";
import type { ForestChunk, TreeInstance } from "../types/ForestChunk";
import { type PlantSite, PlantSpecies } from "../types/Plants";
import { discoveryDefinitions } from "./definitions";
import {
	campfireNotBehindPlants,
	findPlacement,
	hasRoom,
	inView,
	notBehindPlants,
	type PlacementContext,
	type ScreenTrack,
	shelterInSight,
	shelterViewpoint,
	webInSight,
	withinCueBand,
} from "./placement";
import { pointBody } from "./reach";
import { campfireDistance, campfireRadius } from "./tentLayout";

function anchor(kind: AnchorKind, x: number, z: number): DiscoveryAnchor {
	return { kind, x, y: 0, z, facing: 0, along: 0, fromTrail: 3 };
}

function context(overrides: Partial<PlacementContext> = {}): PlacementContext {
	return {
		camera: vec3(0, 1, 0),
		forward: vec3(0, 0, -1),
		restingView: vec3(),
		cueBand: { spark: vec3(0, 0.5, -4), nearest: 3, farthest: 10 },
		torchBand: openTorchBand(),
		foregroundDistance: 6,
		backgroundDistance: 16,
		sightReach: 1.8,
		halfFov: 0.8,
		halfFovVertical: 0.45,
		viewMargin: 0.8,
		viewMarginAbove: 0.8,
		scale: 1,
		body: pointBody,
		largestScale: 1,
		footprint: 0.5,
		trunkClearance: 0,
		perchClearance: 0.4,
		webFacing: 0.5,
		musicTrailReach: 4,
		webNearDistance: 2,
		webFarDistance: 8,
		shelterFacing: 0.5,
		shelterNearDistance: 3,
		shelterFarDistance: 12,
		shelterMargin: 0.3,
		chunks: [],
		plantsShown: true,
		eyes: [],
		preferClearOf: null,
		...overrides,
	};
}

// A trail on screen that judges each spot clear of itself by its x alone.
function screenTrack(clear: (x: number) => boolean): ScreenTrack {
	return { guide: { clearOfTrack: (x) => clear(x) }, viewport: { fov: 50, aspect: 1 }, travel: eagerConfig.travel };
}

describe("shelterInSight", () => {
	const trunk: TreeInstance = {
		along: 0,
		x: 5,
		y: 0,
		z: 0,
		height: 16,
		girth: 1,
		rotation: 0,
		leanX: 0,
		leanZ: 0,
		form: 0,
		tint: 0,
	};
	// A shelter at the origin whose site faces the trail along +X.
	const site: DiscoveryAnchor = { ...anchor(AnchorKind.Roadside, 0, 0), facing: 0 };
	const restingAt = (x: number, z: number, contents: Partial<ForestChunk> = {}): PlacementContext => context({
		restingView: vec3(x, 1.2, z),
		shelterFacing: Math.cos((75 * Math.PI) / 180),
		chunks: [emptyChunk(0), emptyChunk(1, contents)],
	});

	it("accepts a visitor resting in front of the site or well round to one side of it", () => {
		expect(shelterInSight(site, restingAt(8, 0))).toBe(true);
		expect(shelterInSight(site, restingAt(3, 8))).toBe(true);
	});

	it("rejects a visitor resting behind the site or nearly level with its side", () => {
		expect(shelterInSight(site, restingAt(-8, 0))).toBe(false);
		expect(shelterInSight(site, restingAt(1, 8))).toBe(false);
	});

	it("rejects a visitor too near or too far to see the scene", () => {
		expect(shelterInSight(site, restingAt(2, 0))).toBe(false);
		expect(shelterInSight(site, restingAt(13, 0))).toBe(false);
	});

	it("rejects a site whose bench is hidden behind a trunk", () => {
		expect(shelterInSight(site, restingAt(8, 0, { trees: [trunk] }))).toBe(false);
		expect(shelterInSight(site, restingAt(8, 0, { trees: [{ ...trunk, z: 2 }] }))).toBe(true);
	});
});

describe("shelterViewpoint", () => {
	// A shelter 3 m to the side of a straight trail along -Z, its site facing the trail.
	const site: DiscoveryAnchor = { ...anchor(AnchorKind.Roadside, -3, -20), facing: 0 };
	const { shelterNearDistance, shelterFarDistance } = context();
	const ideal = (shelterNearDistance + shelterFarDistance) / 2;
	const trail = (from: number, to: number): Eye[] =>
		Array.from({ length: from - to + 1 }, (_, index) => ({ x: 0, y: 1.2, z: from - index, forwardX: 0, forwardZ: -1 }));

	it("picks a spot short of the shelter, near the middle of its range of distances", () => {
		const view = shelterViewpoint(site, context({ eyes: trail(0, -40), shelterFacing: 0 }));

		expect(view?.z).toBeGreaterThan(site.z);
		expect(Math.hypot((view?.x ?? 0) - site.x, (view?.z ?? 0) - site.z)).toBeCloseTo(ideal, 0);
	});

	it("finds none once the visitor has passed the shelter", () => {
		expect(shelterViewpoint(site, context({ eyes: trail(-21, -40), shelterFacing: 0 }))).toBeNull();
	});
});

describe("hasRoom for a bus shelter", () => {
	const site: DiscoveryAnchor = anchor(AnchorKind.Roadside, 0, 0);
	const rock = { x: 0, y: 0, z: 0, size: 0.4, squash: 1, rotation: 0, form: 0, tint: 0 };

	it("keeps the whole shelter clear of a rock in a neighbouring chunk, not just its footprint", () => {
		expect(hasRoom(site, context({ footprint: 0.5, chunks: [emptyChunk(1, { rocks: [{ ...rock, x: 1.5 }] })] }))).toBe(false);
		expect(hasRoom(site, context({ footprint: 0.5, chunks: [emptyChunk(1, { rocks: [{ ...rock, x: 2.5 }] })] }))).toBe(true);
	});
});

describe("webInSight", () => {
	const height = 1.5;
	const trunk: TreeInstance = {
		along: 0,
		x: 3,
		y: 0,
		z: 0,
		height: 16,
		girth: 1,
		rotation: 0,
		leanX: 0,
		leanZ: 0,
		form: 0,
		tint: 0,
	};
	const stub = { x: 3, y: height, z: 0, yaw: Math.PI / 2, pitch: 0, length: 1.2, radius: 0.06, tint: 0 };
	const end = { x: 0, y: 0, z: 0, sway: 0 };
	const web = (facing: number): DiscoveryAnchor => ({
		...anchor(AnchorKind.Web, 0, 0),
		y: height,
		facing,
		web: {
			hub: vec3(0, height, 0),
			facing,
			radius: 0.3,
			ends: [end, end, end, end, end, end],
			clearance: 0.1,
			perch: { ...stub, x: -20 },
			tree: { ...trunk, x: -20 },
			seed: 1,
		},
	});
	const restingAt = (x: number, z: number, contents: Partial<ForestChunk> = {}): PlacementContext => context({
		restingView: vec3(x, height, z),
		footprint: 0.1,
		webFacing: Math.cos(Math.PI / 3),
		musicTrailReach: 4,
		webNearDistance: 2,
		webFarDistance: 8,
		chunks: [emptyChunk(0), emptyChunk(1, contents)],
	});

	it("accepts a web whose face the visitor will come to rest in front of, and rejects its other side", () => {
		expect(webInSight(web(0), restingAt(5, 0))).toBe(true);
		expect(webInSight(web(0), restingAt(5, 8 * 0.6))).toBe(true);
		expect(webInSight(web(Math.PI), restingAt(5, 0))).toBe(false);
		expect(webInSight(web(Math.PI / 2), restingAt(0, -5))).toBe(true);
	});

	it("rejects a web seen too close to edge on", () => {
		expect(webInSight(web(0), restingAt(1, 5))).toBe(false);
	});

	it("rejects a web whose spider is hidden behind a trunk or a stub", () => {
		expect(webInSight(web(0), restingAt(6, 0, { trees: [trunk] }))).toBe(false);
		expect(webInSight(web(0), restingAt(6, 0, { trees: [{ ...trunk, z: 2 }] }))).toBe(true);
		expect(webInSight(web(0), restingAt(6, 0, { trees: [{ ...trunk, x: -1 }] }))).toBe(true);
		expect(webInSight(web(0), restingAt(6, 0, { perches: [stub] }))).toBe(false);
		expect(webInSight(web(0), restingAt(6, 0, { perches: [{ ...stub, y: height + 0.5 }] }))).toBe(true);
	});

	it("rejects a web too near to show whole or too far off to make out its spider", () => {
		expect(webInSight(web(0), restingAt(1.5, 0))).toBe(false);
		expect(webInSight(web(0), restingAt(8.5, 0))).toBe(false);
	});
});

describe("placement rules", () => {
	it("accepts anchors in front of the camera and rejects those behind or far to the side", () => {
		expect(inView(anchor(AnchorKind.Ground, 0, -10), context())).toBe(true);
		expect(inView(anchor(AnchorKind.Ground, 0, 10), context())).toBe(false);
		expect(inView(anchor(AnchorKind.Ground, 20, -1), context())).toBe(false);
	});

	it("rejects anchors too high or too low to be on screen", () => {
		const high = { ...anchor(AnchorKind.Branch, 0, -8), y: 12 };
		const visible = { ...anchor(AnchorKind.Branch, 0, -8), y: 3 };

		expect(inView(high, context())).toBe(false);
		expect(inView(visible, context())).toBe(true);
	});

	it("only accepts a cue between its nearest and farthest distances from the spark", () => {
		expect(withinCueBand(anchor(AnchorKind.Ground, 0, -5), context())).toBe(false);
		expect(withinCueBand(anchor(AnchorKind.Ground, 0, -10), context())).toBe(true);
		expect(withinCueBand(anchor(AnchorKind.Ground, 0, -20), context())).toBe(false);
	});

	it("keeps discoveries away from the edges of the view", () => {
		const { viewMargin, viewMarginAbove } = eagerConfig.discoveries;
		const margins = context({ viewMargin, viewMarginAbove });
		const nearEdge = anchor(AnchorKind.Ground, Math.tan(0.7) * 10, -10);
		const central = anchor(AnchorKind.Ground, Math.tan(0.2) * 10, -10);

		expect(inView(nearEdge, margins)).toBe(false);
		expect(inView(central, margins)).toBe(true);
	});

	it("lets a tree animal sit higher in the view than an animal on the ground", () => {
		const raised = (kind: AnchorKind) => ({ ...anchor(kind, 0, -8), y: 3.5 });
		const margins = context({ viewMargin: 0.5, viewMarginAbove: 0.9 });

		expect(inView(raised(AnchorKind.Ground), margins)).toBe(false);
		expect(inView(raised(AnchorKind.Branch), margins)).toBe(true);
		expect(inView(raised(AnchorKind.TrunkHigh), margins)).toBe(true);
	});

	it("measures the cue band to the animal's body in three dimensions", () => {
		const onGround = anchor(AnchorKind.Branch, 0, -13);
		const upTree = { ...onGround, y: 5 };

		expect(withinCueBand(onGround, context())).toBe(true);
		expect(withinCueBand(upTree, context())).toBe(false);
	});

	it("puts a koala only on a high trunk anchor and a tent only in a clearing", () => {
		const anchors = [anchor(AnchorKind.Ground, 0, -10), anchor(AnchorKind.TrunkHigh, 1, -9), anchor(AnchorKind.Clearing, -1, -20)];
		const random = new SeededRandom(1);

		const koala = findPlacement(anchors, discoveryDefinitions[DiscoveryType.Koala].rules, context(), random);
		const tent = findPlacement(anchors, discoveryDefinitions[DiscoveryType.Tent].rules, context(), random);

		expect(koala?.kind).toBe(AnchorKind.TrunkHigh);
		expect(tent?.kind).toBe(AnchorKind.Clearing);
	});

	it("places a self-lit tent in the distance, beyond the light's reach", () => {
		const anchors = [anchor(AnchorKind.Clearing, 2, -22)];

		const tent = findPlacement(anchors, discoveryDefinitions[DiscoveryType.Tent].rules, context(), new SeededRandom(1));

		expect(tent).not.toBeNull();
	});

	it("picks from the anchors clear of the track on screen when there are any", () => {
		const anchors = [anchor(AnchorKind.Ground, -2, -10), anchor(AnchorKind.Ground, 0, -10), anchor(AnchorKind.Ground, 2, -10)];
		const preferClearOf = screenTrack((x) => x > 1);
		const random = new SeededRandom(4);
		const rules = discoveryDefinitions[DiscoveryType.Kangaroo].rules;

		const picks = Array.from({ length: 20 }, () => findPlacement(anchors, rules, context({ preferClearOf }), random));

		expect(picks.every((picked) => picked?.x === 2)).toBe(true);
	});

	it("falls back to any suitable anchor when none is clear of the track", () => {
		const anchors = [anchor(AnchorKind.Ground, 0, -10)];
		const rules = discoveryDefinitions[DiscoveryType.Kangaroo].rules;

		const picked = findPlacement(anchors, rules, context({ preferClearOf: screenTrack(() => false) }), new SeededRandom(1));

		expect(picked).toBe(anchors[0]);
	});

	it("keeps a kangaroo out of the extreme foreground", () => {
		const anchors = [anchor(AnchorKind.Ground, 0, -4.5)];
		const rules = discoveryDefinitions[DiscoveryType.Kangaroo].rules;

		const kangaroo = findPlacement(anchors, rules, context(), new SeededRandom(1));

		expect(kangaroo).toBeNull();
	});
});

describe("plants in front of a discovery", () => {
	// A bush halfway between the visitor, looking along -z, and a spot on the ground 6 m ahead.
	const bush: PlantSite = {
		species: PlantSpecies.SilverWattle,
		x: 0,
		y: 0,
		z: -3,
		height: 2,
		spread: 0.5,
		reach: 0.8,
		columns: [{ x: 0, z: -3, radius: 0.8, low: 0, high: 2 }],
	};
	const behindBush = anchor(AnchorKind.Ground, 0, -6);
	const eyes = [{ x: 0, y: 1, z: 0, forwardX: 0, forwardZ: -1 }];
	const chunks = [emptyChunk(0, { plants: { clumps: [], fronds: [], sprays: [], stems: [], sites: [bush] } })];
	const rules = [notBehindPlants, campfireNotBehindPlants];

	it("keeps a discovery from behind a plant that is drawn", () => {
		expect(findPlacement([behindBush], rules, context({ chunks, eyes }), new SeededRandom(1))).toBeNull();
	});

	it("places a discovery behind a plant that is not drawn, because its atlas failed to load", () => {
		expect(findPlacement([behindBush], rules, context({ chunks, eyes, plantsShown: false }), new SeededRandom(1))).toBe(behindBush);
	});
});

describe("music placement", () => {
	it("keeps the gramophone within its reach of the trail", () => {
		const rules = discoveryDefinitions[DiscoveryType.Music].rules;
		const besideTrail = { ...anchor(AnchorKind.Ground, 0, -10), fromTrail: 3 };
		const amongTrees = { ...anchor(AnchorKind.Ground, 0, -10), fromTrail: 9 };

		const placed = findPlacement([amongTrees, besideTrail], rules, context(), new SeededRandom(1));

		expect(placed).toBe(besideTrail);
		expect(findPlacement([amongTrees], rules, context(), new SeededRandom(1))).toBeNull();
	});

	it("lets the gramophone stand further out when its reach is longer", () => {
		const amongTrees = { ...anchor(AnchorKind.Ground, 0, -10), fromTrail: 9 };
		const { rules } = discoveryDefinitions[DiscoveryType.Music];

		expect(findPlacement([amongTrees], rules, context({ musicTrailReach: 8 }), new SeededRandom(1))).toBeNull();
		expect(findPlacement([amongTrees], rules, context({ musicTrailReach: 10 }), new SeededRandom(1))).toBe(amongTrees);
	});
});

describe("room around a discovery", () => {
	function tree(x: number, z: number): TreeInstance {
		return { along: 0, x, y: 0, z, height: 15, girth: 1, rotation: 0, leanX: 0, leanZ: 0, form: 0, tint: 0 };
	}

	function footprintOf(type: DiscoveryType): number {
		const settings = eagerConfig.discoveries.types[type];
		return settings.footprint * Math.max(settings.scaleMin, settings.scaleMax);
	}

	function placeAlone(seed: number, types: readonly DiscoveryType[]): Simulation {
		const simulation = new Simulation(seed, () => eagerConfig, { discoveryTypes: types });
		travelThenPause(simulation, 4, 0);
		runUntil(simulation, 3, () => simulation.discoveries.active !== null);
		return simulation;
	}

	// A trunk animal is moved out from its anchor on the bark, so the anchor is found by height and nearness.
	function anchorOf(simulation: Simulation, active: ActiveDiscovery): DiscoveryAnchor | undefined {
		const reach = eagerConfig.discoveries.types[active.type].trunkClearance * active.scale + 1e-9;
		for (const chunk of activeChunks(simulation.forest)) {
			const found = chunk.anchors.find((candidate) => candidate.y === active.y
				&& Math.hypot(candidate.x - active.x, candidate.z - active.z) <= reach);
			if (found)
				return found;
		}
		return undefined;
	}

	it("rejects a spot on the ground when a tree in the next chunk is within the footprint", () => {
		const spot = anchor(AnchorKind.Ground, 0, -10);
		const own = emptyChunk(0);
		const next = emptyChunk(1);
		next.trees.push(tree(0.8, -10));

		const ownOnly = hasRoom(spot, context({ chunks: [own] }));
		const both = hasRoom(spot, context({ chunks: [own, next] }));

		expect(ownOnly).toBe(true);
		expect(both).toBe(false);
	});

	it("lets a spot at the foot of a tree touch that tree but not its neighbour", () => {
		const chunk = emptyChunk(0);
		const own = tree(0, -10);
		chunk.trees.push(own);
		const spot = { ...anchor(AnchorKind.TreeBase, 0.6, -10), tree: own };

		const alone = hasRoom(spot, context({ chunks: [chunk] }));
		chunk.trees.push(tree(1.4, -10));
		const crowded = hasRoom(spot, context({ chunks: [chunk] }));

		expect(alone).toBe(true);
		expect(crowded).toBe(false);
	});

	it("rejects an animal on a branch that would sit inside a neighbouring trunk", () => {
		const chunk = emptyChunk(0);
		const own = tree(0, -10);
		chunk.trees.push(own, tree(2.3, -10));
		const clear = { ...anchor(AnchorKind.Branch, 1.2, -10), y: 4.5, tree: own };
		const againstTrunk = { ...anchor(AnchorKind.Branch, 1.9, -10), y: 4.5, tree: own };

		expect(hasRoom(clear, context({ chunks: [chunk], footprint: 0.3 }))).toBe(true);
		expect(hasRoom(againstTrunk, context({ chunks: [chunk], footprint: 0.3 }))).toBe(false);
	});

	it("keeps every placed goanna's footprint clear of the trunks and rocks in all active chunks", { timeout: slowTestTimeout }, () => {
		const footprint = footprintOf(DiscoveryType.Goanna);
		let placed = 0;
		let overlaps = 0;

		for (let seed = 1; seed <= 30; seed++) {
			const simulation = placeAlone(seed, [DiscoveryType.Goanna]);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			for (const chunk of activeChunks(simulation.forest)) {
				for (const trunk of chunk.trees) {
					if (Math.hypot(active.x - trunk.x, active.z - trunk.z) < barkRadius(trunk, treeFormOf(trunk), 0) + footprint)
						overlaps++;
				}
				overlaps += chunk.rocks.filter((rock) => Math.hypot(active.x - rock.x, active.z - rock.z) < rock.size + footprint).length;
			}
		}

		expect(placed).toBeGreaterThanOrEqual(15);
		expect(overlaps).toBe(0);
	});

	it("keeps every placed tent's campfire clear of the trunks and rocks in all active chunks", { timeout: slowTestTimeout }, () => {
		let placed = 0;
		let overlaps = 0;

		for (let seed = 1; seed <= 30; seed++) {
			const simulation = placeAlone(seed, [DiscoveryType.Tent]);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			const fireX = active.x + Math.cos(active.facing) * campfireDistance * active.scale;
			const fireZ = active.z - Math.sin(active.facing) * campfireDistance * active.scale;
			const radius = campfireRadius * active.scale;
			for (const chunk of activeChunks(simulation.forest)) {
				for (const trunk of chunk.trees) {
					if (Math.hypot(fireX - trunk.x, fireZ - trunk.z) < barkRadius(trunk, treeFormOf(trunk), 0) + radius)
						overlaps++;
				}
				overlaps += chunk.rocks.filter((rock) => Math.hypot(fireX - rock.x, fireZ - rock.z) < rock.size + radius).length;
			}
		}

		expect(placed).toBeGreaterThanOrEqual(10);
		expect(overlaps).toBe(0);
	});

	it("puts a sugar glider's middle its own trunk clearance out from the bark", { timeout: slowTestTimeout }, () => {
		const clearance = eagerConfig.discoveries.types[DiscoveryType.SugarGlider].trunkClearance;
		const local = vec3();
		const centreline = vec3();
		let placed = 0;

		for (let seed = 1; seed <= 15; seed++) {
			const simulation = placeAlone(seed, [DiscoveryType.SugarGlider]);
			const active = simulation.discoveries.active;
			const tree = active ? anchorOf(simulation, active)?.tree : undefined;
			if (!active || !tree)
				continue;

			const form = treeFormOf(tree);
			placed++;
			treeLocalToWorld(tree, trunkPoint(form, (active.y - tree.y) / tree.height, local), centreline);
			const fromCentreline = Math.hypot(active.x - centreline.x, active.z - centreline.z);
			expect(fromCentreline).toBeCloseTo(barkRadius(tree, form, active.y - tree.y) + clearance * active.scale, 2);
		}

		expect(placed).toBeGreaterThanOrEqual(8);
	});

	it("keeps every placed tree animal's body clear of the trunks and branches of other trees", { timeout: slowTestTimeout }, () => {
		const point = vec3();
		const local = vec3();
		const start = vec3();
		const tip = vec3();
		let placed = 0;
		let overlaps = 0;

		for (let seed = 1; seed <= 30; seed++) {
			const simulation = placeAlone(seed, treeAnimals);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			const footprint = footprintOf(active.type);
			const centre = vec3(active.x, active.y + footprint, active.z);
			const own = anchorOf(simulation, active)?.tree;
			for (const chunk of activeChunks(simulation.forest)) {
				for (const other of chunk.trees) {
					if (other === own)
						continue;

					const form = treeFormOf(other);
					for (let i = 0; i <= 200; i++) {
						treeLocalToWorld(other, trunkPoint(form, i / 200, local), point);
						const distance = Math.hypot(point.x - centre.x, point.y - centre.y, point.z - centre.z);
						if (distance < barkRadius(other, form, point.y - other.y) + footprint)
							overlaps++;
					}
					for (const branch of form.branches) {
						treeLocalToWorld(other, trunkPoint(form, branch.height, local), start);
						treeLocalToWorld(other, branchTip(form, branch, local), tip);
						for (let i = 0; i <= 40; i++) {
							const t = i / 40;
							const distance = Math.hypot(
								start.x + (tip.x - start.x) * t - centre.x,
								start.y + (tip.y - start.y) * t - centre.y,
								start.z + (tip.z - start.z) * t - centre.z,
							);
							if (distance < branchRadius(form, branch) * other.height * other.girth + footprint)
								overlaps++;
						}
					}
				}
			}
		}

		expect(placed).toBeGreaterThanOrEqual(20);
		expect(overlaps).toBe(0);
	});

	it("never generates a spot on the ground within a footprint of a root or a timber", { timeout: slowTestTimeout }, () => {
		const groundTypes = typesOn(AnchorKind.Ground);
		const clearingTypes = typesOn(AnchorKind.Clearing);
		const largestOnGround = Math.max(...groundTypes.map(footprintOf));
		const largestInClearing = Math.max(...clearingTypes.map(footprintOf));
		let spots = 0;
		let overlaps = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig);
			const chunks = activeChunks(simulation.forest);
			for (const chunk of chunks) {
				for (const spot of chunk.anchors) {
					if (spot.kind !== AnchorKind.Ground && spot.kind !== AnchorKind.Clearing)
						continue;

					spots++;
					const largest = spot.kind === AnchorKind.Ground ? largestOnGround : largestInClearing;
					for (const other of chunks) {
						overlaps += other.roots
							.filter((root) => horizontalDistanceToLength(root, spot.x, spot.z) < root.radius + largest)
							.length;
						overlaps += [...other.timber, ...other.markerPosts]
							.filter((timber) => horizontalDistanceToLength(timber, spot.x, spot.z) < timber.width / 2 + largest)
							.length;
					}
				}
			}
		}

		expect(spots).toBeGreaterThan(100);
		expect(overlaps).toBe(0);
	});
});
