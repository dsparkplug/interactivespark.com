import type { ExperienceConfig } from "../config/schema";
import { clamp } from "../shared/math";
import { type Vec3, vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type {
	CanopyInstance,
	ForestChunk,
	GrassInstance,
	RockInstance,
	StumpInstance,
	TreeInstance,
} from "../types/ForestChunk";
import {
	barkRadius,
	clearOfRocks,
	clearOfSpots,
	clearOfStumps,
	clearOfTrunks,
	standsClear,
} from "./clearance";
import { placeFungi } from "./ghostFungi";
import type { GroundSurface } from "./GroundSurface";
import { chunksSeen } from "./plantGrid";
import { hasPlants, placePlants } from "./plants";
import { rockFormCount } from "./rockForms";
import { hashSeed, SeededRandom } from "./seededRandom";
import { findShelterSite } from "./shelterSite";
import { stumpReach } from "./stumpForm";
import { type TrailCurve, type TrailLocation, type TrailSample, windingReach } from "./TrailCurve";
import { placeTrailFeatures } from "./trailFeatures";
import {
	type BranchForm,
	branchPoint,
	branchSwayHeight,
	canopyHang,
	type TreeForm,
	treeFormOf,
	treeForms,
	treeLocalToWorld,
	treeSink,
	trunkPoint,
} from "./treeForms";
import { placeTreeAnchors, placeWebs } from "./treeSpots";
import { facingTowards } from "./yawAlong";

type ChunkConfig = Pick<
	ExperienceConfig,
	"chunks" | "trees" | "rocks" | "stumps" | "grass" | "mushrooms" | "plants" | "discoveries" | "ambient" | "singletrack" | "palette" | "spark"
>;

// Chunks built so far without their plants, by index. A chunk's plants depend on what is in the chunks around it, so
// keeping these saves building the same chunks again for each of their neighbours.
export type BareChunks = Map<number, ForestChunk>;

interface ChunkRange {
	start: number;
	end: number;
}

interface Placement {
	x: number;
	z: number;
	lateral: number;
	offset: number;
	along: number;
}

const attemptsPerItem = 6;
const rockBury = 0.35;
// Where the trail winds back, items up to this many times their furthest distance from the trail apart along it can
// stand close enough to crowd. At the default winding the furthest found was 1.7 times.
const crowdingFactor = 2;
// How strongly each kind keeps to the near side of its band beside the trail; 0 spreads it evenly across the band.
const treeEdgeBias = 0.3;
const rockEdgeBias = 0.5;
const groundAnchorEdgeBias = 0.2;
const canopyTiltMax = 0.25;
// The height above the ground, in metres, that a leaf spray hangs no lower than, so one on a low branch stays above the
// camera and clear of the ground.
const canopyClearance = 1.6;
const rockSquashMin = 0.45;
const rockSquashMax = 0.85;
// How far a ground anchor's facing strays from looking straight at the trail.
const groundAnchorFacingJitter = 0.6;
const mushroomTilt = 0.12;
const stumpEdgeBias = 0.3;
// Room left around a stump's foot, so a ghost fungus cluster on a neighbouring trunk does not grow into it.
const stumpSpacing = 0.5;

// Places an item beside the trail: picks a distance along the chunk, a side and an offset, and rejects spots that
// come within the clearance of any part of the trail (which matters where the trail doubles back).
function placeBesideTrail(
	random: SeededRandom,
	trail: TrailCurve,
	chunk: ChunkRange,
	clearance: number,
	maxLateral: number,
	bias: number,
	sample: TrailSample,
): Placement | null {
	const distance = random.range(chunk.start, chunk.end);
	const side = random.chance(0.5) ? 1 : -1;
	const lateral = random.towardsMin(clearance, maxLateral, bias);
	const { x, z } = trail.pointAt(distance, lateral * side, sample);
	if (trail.distanceTo(x, z, distance - windingReach, distance + windingReach) < clearance)
		return null;

	return { x, z, lateral, offset: lateral * side, along: distance };
}

function crowds(trees: readonly TreeInstance[], x: number, z: number, minSpacingSquared: number): boolean {
	return trees.some((tree) => (tree.x - x) ** 2 + (tree.z - z) ** 2 < minSpacingSquared);
}

// A chunk's tree pass before any tree gives way to the chunks behind. Its trees are always among these, so a later
// chunk can keep clear of them by repeating this pass alone.
function proposeTrees(
	random: SeededRandom,
	ground: GroundSurface,
	range: ChunkRange,
	config: ChunkConfig,
	sample: TrailSample,
): TreeInstance[] {
	const settings = config.trees;
	const minSpacingSquared = settings.minSpacing * settings.minSpacing;
	const trees: TreeInstance[] = [];
	for (let attempt = 0; attempt < settings.perChunk * attemptsPerItem && trees.length < settings.perChunk; attempt++) {
		const spot = placeBesideTrail(random, ground.trail, range, settings.trailClearance, settings.maxLateral, treeEdgeBias, sample);
		if (!spot || crowds(trees, spot.x, spot.z, minSpacingSquared))
			continue;

		const form = random.int(0, treeForms.length - 1);
		const height = random.range(settings.heightMin, settings.heightMax);
		const radius = random.range(settings.radiusMin, settings.radiusMax);
		const ratio = treeFormOf({ form }).radiusRatio;
		trees.push({
			along: spot.along,
			x: spot.x,
			y: ground.heightAtTrail(spot.along, spot.offset) - treeSink,
			z: spot.z,
			height,
			girth: clamp(radius / (ratio * height), settings.girthMin, settings.girthMax),
			rotation: random.range(0, Math.PI * 2),
			leanX: random.range(-settings.leanMax, settings.leanMax),
			leanZ: random.range(-settings.leanMax, settings.leanMax),
			form,
			tint: random.next(),
		});
	}
	return trees;
}

// How many chunks either side can hold a tree close enough to crowd a tree, rock or stump of this one.
function crowdingReach(config: ChunkConfig): number {
	const furthest = Math.max(config.trees.maxLateral, config.rocks.maxLateral, config.stumps.maxLateral);
	return Math.ceil(furthest * crowdingFactor / config.chunks.length);
}

// The trees proposed by the chunks either side, which this chunk's rocks, stumps and grisettes keep clear of.
interface NearbyTrees {
	behind: readonly TreeInstance[];
	ahead: readonly TreeInstance[];
}

function clearOfNearbyTrunks(chunk: ForestChunk, nearby: NearbyTrees, x: number, z: number, radius: number): boolean {
	return clearOfTrunks(chunk.trees, x, z, radius)
		&& clearOfTrunks(nearby.behind, x, z, radius)
		&& clearOfTrunks(nearby.ahead, x, z, radius);
}

// The trees proposed by the chunks from first to last, one chunk per step. Proposals are repeated from each chunk's
// own stream, so every chunk can still be generated on its own and comes out the same whichever order chunks are built
// in. They include every tree those chunks keep, and a few that give way to the chunks behind them.
function* proposedTrees(
	first: number,
	last: number,
	worldSeed: number,
	ground: GroundSurface,
	config: ChunkConfig,
	sample: TrailSample,
): Generator<void, TreeInstance[]> {
	const trees: TreeInstance[] = [];
	for (let index = Math.max(0, first); index <= last; index++) {
		const start = index * config.chunks.length;
		const random = new SeededRandom(chunkSeed(worldSeed, index)).fork("trees");
		trees.push(...proposeTrees(random, ground, { start, end: start + config.chunks.length }, config, sample));
		yield;
	}
	return trees;
}

function placeTrees(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	behind: readonly TreeInstance[],
	config: ChunkConfig,
	sample: TrailSample,
): void {
	const minSpacingSquared = config.trees.minSpacing * config.trees.minSpacing;
	for (const tree of proposeTrees(random, ground, chunk, config, sample)) {
		if (!crowds(behind, tree.x, tree.z, minSpacingSquared))
			chunk.trees.push(tree);
	}
}

interface CanopySites {
	tips: readonly BranchForm[];
	inner: readonly BranchForm[];
}

// Where each form's leaf sprays go: the crown first, then the branch tips from the highest down, then further back
// along the longest branches. A lower cluster count thins the lower canopy and keeps the crown.
const canopySites: readonly CanopySites[] = treeForms.map((form) => ({
	tips: [...form.branches].sort((a, b) => b.height - a.height),
	inner: [...form.branches].sort((a, b) => b.length - a.length),
}));

function canopySitesOf(tree: TreeInstance): CanopySites {
	const sites = canopySites[tree.form];
	if (!sites)
		throw new Error(`Tree form ${tree.form} does not exist.`);

	return sites;
}

function crownSite(form: TreeForm, out: Vec3): number {
	trunkPoint(form, 1, out);
	return 1;
}

function branchSite(form: TreeForm, branch: BranchForm, t: number, out: Vec3): number {
	branchPoint(form, branch, t, out);
	return branchSwayHeight(branch, t);
}

// Writes where a leaf spray hangs on the tree, in unit space, and returns that point's share of the tree's sway.
function canopySite(form: TreeForm, sites: CanopySites, cluster: number, random: SeededRandom, out: Vec3): number {
	if (cluster === 0)
		return crownSite(form, out);

	const tip = sites.tips[cluster - 1];
	if (tip)
		return branchSite(form, tip, random.range(0.85, 1), out);

	const inner = sites.inner[(cluster - 1 - sites.tips.length) % sites.inner.length];
	if (inner)
		return branchSite(form, inner, random.range(0.5, 0.75), out);
	return crownSite(form, out);
}

// Each tree draws from a stream of its own, so a lower quality level gives each tree the first of the same sprays.
function placeCanopy(random: SeededRandom, chunk: ForestChunk, config: ChunkConfig): void {
	const settings = config.trees;
	const local = vec3();
	const world = vec3();
	for (const [index, tree] of chunk.trees.entries()) {
		const form = treeFormOf(tree);
		const sites = canopySitesOf(tree);
		const own = random.fork(`${index}`);

		for (let cluster = 0; cluster < settings.canopyClusters; cluster++) {
			const swayHeight = canopySite(form, sites, cluster, own, local);
			treeLocalToWorld(tree, local, world);
			const hangRoom = (world.y - tree.y - treeSink - canopyClearance) / (1 - canopyHang);
			const canopy: CanopyInstance = {
				x: world.x,
				y: world.y,
				z: world.z,
				size: Math.min(own.range(settings.canopySizeMin, settings.canopySizeMax), Math.max(0, hangRoom)),
				rotation: own.range(0, Math.PI * 2),
				tilt: own.range(-canopyTiltMax, canopyTiltMax),
				tint: own.next(),
				treeX: tree.x,
				treeZ: tree.z,
				swayHeight,
			};
			chunk.canopy.push(canopy);
		}
	}
}

// A rock keeps clear of the trees ahead as well as behind, because the chunks ahead place their trees without knowing
// of it.
function placeRocks(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	nearby: NearbyTrees,
	config: ChunkConfig,
	sample: TrailSample,
): void {
	const settings = config.rocks;
	for (let attempt = 0; attempt < settings.perChunk * attemptsPerItem && chunk.rocks.length < settings.perChunk; attempt++) {
		const spot = placeBesideTrail(random, ground.trail, chunk, settings.trailClearance, settings.maxLateral, rockEdgeBias, sample);
		if (!spot)
			continue;

		const size = settings.sizeMin + (settings.sizeMax - settings.sizeMin) * Math.pow(random.next(), 2.2);
		if (spot.lateral < settings.trailClearance + size || !clearOfNearbyTrunks(chunk, nearby, spot.x, spot.z, size))
			continue;

		const rock: RockInstance = {
			x: spot.x,
			y: ground.heightAtTrail(spot.along, spot.offset) - size * rockBury,
			z: spot.z,
			size,
			squash: random.range(rockSquashMin, rockSquashMax),
			rotation: random.range(0, Math.PI * 2),
			form: random.int(0, rockFormCount - 1),
			tint: random.next(),
		};
		chunk.rocks.push(rock);
	}
}

// Old stumps of felled or fallen eucalypts beside the trail, kept clear of the trunks around them and of their own
// chunk's rocks and stumps. A neighbouring chunk's rocks and stumps are known only by placing them too, which costs
// more than the rare pair that meet across a chunk boundary.
function placeStumps(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	nearby: NearbyTrees,
	config: ChunkConfig,
	sample: TrailSample,
): void {
	const settings = config.stumps;
	for (let attempt = 0; attempt < settings.perChunk * attemptsPerItem && chunk.stumps.length < settings.perChunk; attempt++) {
		const spot = placeBesideTrail(random, ground.trail, chunk, settings.trailClearance, settings.maxLateral, stumpEdgeBias, sample);
		if (!spot)
			continue;

		const stump: StumpInstance = {
			x: spot.x,
			y: ground.heightAtTrail(spot.along, spot.offset),
			z: spot.z,
			along: spot.along,
			radius: random.range(settings.radiusMin, settings.radiusMax),
			height: random.range(settings.heightMin, settings.heightMax),
			rotation: random.range(0, Math.PI * 2),
			tint: random.next(),
		};
		const foot = stumpReach(stump);
		const reach = foot + stumpSpacing;
		const fromTrail = ground.trail.distanceTo(spot.x, spot.z, spot.along - windingReach, spot.along + windingReach);
		if (fromTrail < settings.trailClearance + foot
				|| !clearOfNearbyTrunks(chunk, nearby, spot.x, spot.z, reach)
				|| !clearOfRocks(chunk.rocks, spot.x, spot.z, reach)
				|| !clearOfStumps(chunk.stumps, spot.x, spot.z, reach))
			continue;

		chunk.stumps.push(stump);
	}
}

// Grass is not kept clear of trunks or rocks. A tuft at the edge of one reads as growing against it, and checking every
// tuft would cost more than it shows. A lower quality level draws the first of the same tufts, so going on past those
// it draws gives plants the same ones to avoid at every level.
function placeGrass(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, config: ChunkConfig, sample: TrailSample): void {
	const settings = config.grass;
	const { grassChecked } = config.plants;
	const isFull = (attempt: number, tufts: readonly GrassInstance[], most: number): boolean =>
		attempt >= most * attemptsPerItem || tufts.length >= most;
	const isDrawnFull = (attempt: number): boolean => isFull(attempt, chunk.grass, settings.perChunk);
	const isCheckedFull = (attempt: number): boolean => isFull(attempt, chunk.plantTufts, grassChecked);
	for (let attempt = 0; !isDrawnFull(attempt) || !isCheckedFull(attempt); attempt++) {
		const spot = placeBesideTrail(
			random,
			ground.trail,
			chunk,
			settings.trailClearance,
			settings.maxLateral,
			settings.edgeBias * 2,
			sample,
		);
		if (!spot)
			continue;

		const grass: GrassInstance = {
			x: spot.x,
			y: ground.heightAtTrail(spot.along, spot.offset),
			z: spot.z,
			height: random.range(settings.heightMin, settings.heightMax),
			rotation: random.range(0, Math.PI),
			tint: random.next(),
		};
		if (!isDrawnFull(attempt))
			chunk.grass.push(grass);
		if (!isCheckedFull(attempt))
			chunk.plantTufts.push(grass);
	}
}

function placeAnchors(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, config: ChunkConfig, sample: TrailSample): void {
	const trail = ground.trail;
	const settings = config.discoveries;
	for (let i = 0; i < settings.anchorsPerChunk; i++) {
		const isClearing = random.chance(settings.clearingShare);
		const reach = isClearing ? settings.clearingTrailFar : settings.groundTrailFar;
		const clearance = isClearing ? settings.clearingTrailNear : settings.groundTrailNear;
		const spot = placeBesideTrail(random, trail, chunk, clearance, reach, groundAnchorEdgeBias, sample);
		if (!spot || !standsClear(chunk, spot.x, spot.z, settings.bodyClearance))
			continue;

		const y = ground.heightAtTrail(spot.along, spot.offset);
		trail.sample(spot.along, sample);
		const jitter = random.range(-groundAnchorFacingJitter, groundAnchorFacingJitter);
		const facing = facingTowards(spot.x, spot.z, sample.x, sample.z) + jitter;
		const kind = isClearing ? AnchorKind.Clearing : AnchorKind.Ground;
		chunk.anchors.push({ kind, x: spot.x, y, z: spot.z, facing, along: spot.along, fromTrail: spot.lateral });
	}
}

// Vermilion grisettes: small groups in the leaf litter around a few trees, which they live in partnership with. A group
// reaches far enough from its tree to meet a neighbour's trunk, in this chunk or the next. Only this chunk's rocks are
// checked: a neighbour's rocks are known only by placing them too, which costs more than the rare grisette near the
// boundary that stands inside a neighbouring chunk's rock.
// Each tree's group draws from a stream of its own, and every grisette makes the same draws whether or not it is kept,
// so a lower quality level keeps the first of the same grisettes in each group.
function placeMushrooms(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	nearby: NearbyTrees,
	config: ChunkConfig,
): void {
	const settings = config.mushrooms;
	const location: TrailLocation = { along: 0, lateral: 0 };
	for (const [index, tree] of chunk.trees.entries()) {
		const own = random.fork(`${index}`);
		if (!own.chance(settings.groupShare))
			continue;

		const form = treeFormOf(tree);
		const angle = own.range(0, Math.PI * 2);
		const reach = barkRadius(tree, form, 0) + own.range(settings.reachMin, settings.reachMax);
		const centreX = tree.x + Math.cos(angle) * reach;
		const centreZ = tree.z + Math.sin(angle) * reach;
		const count = own.int(settings.perGroupMin, settings.perGroupMax);
		for (let i = 0; i < count; i++) {
			const direction = own.range(0, Math.PI * 2);
			const spread = own.range(0, settings.groupRadius);
			const x = centreX + Math.cos(direction) * spread;
			const z = centreZ + Math.sin(direction) * spread;
			const height = own.range(settings.heightMin, settings.heightMax);
			const rotation = own.range(0, Math.PI * 2);
			const tiltX = own.range(-mushroomTilt, mushroomTilt);
			const tiltZ = own.range(-mushroomTilt, mushroomTilt);
			const tint = own.next();
			const trailDistance = ground.trail.distanceTo(x, z, tree.along - windingReach, tree.along + windingReach);
			if (trailDistance < settings.trailClearance
					|| !clearOfRocks(chunk.rocks, x, z, 0)
					|| !clearOfStumps(chunk.stumps, x, z, 0)
					|| !clearOfNearbyTrunks(chunk, nearby, x, z, 0)
					|| !clearOfSpots(chunk.anchors, x, z, 0, config.discoveries.bodyClearance))
				continue;

			const y = ground.groundHeightAt(x, z, tree.along - windingReach, tree.along + windingReach, location);
			chunk.mushrooms.push({ x, y, z, height, rotation, tiltX, tiltZ, tint });
		}
	}
}

function chunkSeed(worldSeed: number, index: number): number {
	return hashSeed(worldSeed, index);
}

// Generates the contents of one stretch of trail. The same world seed and index always give the same chunk.
export function generateChunk(
	index: number,
	worldSeed: number,
	ground: GroundSurface,
	config: ChunkConfig,
	bareChunks?: BareChunks,
): ForestChunk {
	const steps = buildChunk(index, worldSeed, ground, config, bareChunks);
	let step = steps.next();
	while (!step.done)
		step = steps.next();
	return step.value;
}

// Builds a chunk one placement pass at a time, so the work can be spread across frames. The bare chunks must all come
// from the same seed, ground and settings. Any that are missing are built and added.
export function* buildChunk(
	index: number,
	worldSeed: number,
	ground: GroundSurface,
	config: ChunkConfig,
	bareChunks: BareChunks = new Map(),
): Generator<void, ForestChunk> {
	const bare = yield* bareChunk(index, worldSeed, ground, config, bareChunks);
	if (bare.start < 0 || !hasPlants(config.plants))
		return bare;

	const nearby: ForestChunk[] = [];
	const seen = chunksSeen(config.chunks.length);
	for (let near = index - seen; near <= index + seen; near++)
		nearby.push(yield* bareChunk(near, worldSeed, ground, config, bareChunks));
	yield;
	const random = new SeededRandom(bare.seed).fork("plants");
	return { ...bare, plants: yield* placePlants(worldSeed, random, ground, bare, nearby, config.plants, config.spark.minHeight) };
}

function* bareChunk(
	index: number,
	worldSeed: number,
	ground: GroundSurface,
	config: ChunkConfig,
	bareChunks: BareChunks,
): Generator<void, ForestChunk> {
	const built = bareChunks.get(index);
	if (built)
		return built;

	const chunk = yield* buildBareChunk(index, worldSeed, ground, config);
	bareChunks.set(index, chunk);
	return chunk;
}

// Everything in a chunk but its plants.
function* buildBareChunk(
	index: number,
	worldSeed: number,
	ground: GroundSurface,
	config: ChunkConfig,
): Generator<void, ForestChunk> {
	const seed = chunkSeed(worldSeed, index);
	const random = new SeededRandom(seed);
	const start = index * config.chunks.length;
	const chunk: ForestChunk = {
		index,
		seed,
		start,
		end: start + config.chunks.length,
		trees: [],
		canopy: [],
		rocks: [],
		stumps: [],
		grass: [],
		plantTufts: [],
		anchors: [],
		fungi: [],
		fungusPools: [],
		mushrooms: [],
		roots: [],
		perches: [],
		timber: [],
		markerPosts: [],
		signs: [],
		plants: { clumps: [], fronds: [], sprays: [], stems: [], sites: [] },
	};
	const sample: TrailSample = { x: 0, z: 0, heading: 0 };

	if (start < 0)
		return chunk;

	// Only the later of two chunks gives way, so a tree checks the chunks behind it.
	const reach = crowdingReach(config);
	const behind = yield* proposedTrees(index - reach, index - 1, worldSeed, ground, config, sample);
	placeTrees(random.fork("trees"), ground, chunk, behind, config, sample);
	yield;
	const ahead = yield* proposedTrees(index + 1, index + reach, worldSeed, ground, config, sample);
	const nearby: NearbyTrees = { behind, ahead };
	placeCanopy(random.fork("canopy"), chunk, config);
	placeRocks(random.fork("rocks"), ground, chunk, nearby, config, sample);
	placeStumps(random.fork("stumps"), ground, chunk, nearby, config, sample);
	yield;
	placeGrass(random.fork("grass"), ground, chunk, config, sample);
	yield;
	placeTrailFeatures(random.fork("trail"), ground, chunk, config);
	yield;
	placeTreeAnchors(random.fork("perches"), ground, chunk, config.discoveries, sample);
	yield;
	placeAnchors(random.fork("anchors"), ground, chunk, config, sample);
	placeWebs(random.fork("webs"), ground, chunk, config.discoveries.web, sample);
	const shelter = findShelterSite(random.fork("shelters"), ground, chunk, config.discoveries.busShelter, sample);
	if (shelter)
		chunk.anchors.push(shelter);
	yield;
	placeFungi(random.fork("fungi"), ground, chunk, config);
	placeMushrooms(random.fork("mushrooms"), ground, chunk, nearby, config);
	return chunk;
}
