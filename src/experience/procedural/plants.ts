import { vec3 } from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import type { ForestChunk, MushroomInstance, RockInstance } from "../types/ForestChunk";
import { type ChunkPlants, type PlantFrond, type PlantLayer, type PlantLayers, PlantSpecies } from "../types/Plants";
import { clearOfTrailFeatures, clearOfTrunks } from "./clearance";
import { coralPeaPieces, placeCoralPeas } from "./coralPea";
import type { GroundSurface } from "./GroundSurface";
import {
	add,
	countFor,
	Favours,
	groundSearch,
	habits,
	longestReach,
	pause,
	type PlacedPlant,
	type PlantBed,
	type PlantsSettings,
	reachOf,
	standsApart,
	within,
} from "./plantBed";
import { distanceFromTrail, fits, isBehindTuft } from "./plantClearance";
import {
	emptyLayers,
	growBracken,
	growClump,
	type GrownPlant,
	growSheOak,
	growShrub,
	sheOakPieces,
	shrubPieces,
	type ShrubStyle,
} from "./plantForms";
import { furthestPlant, gridMargin, prepareGrid } from "./plantGrid";
import type { SeededRandom } from "./seededRandom";
import { type TrailSample, windingReach } from "./TrailCurve";

type SpeciesSettings = PlantsSettings[PlantSpecies];

const wattle: ShrubStyle = {
	flowers: PlantImage.SilverWattle,
	leaves: PlantImage.SilverWattleLeaves,
	stems: 5,
	spraysPerStem: 5,
	spraySize: 0.36,
	stemRadius: 0.006,
	spread: 0.2,
	sway: 0.05,
};
const teaTree: ShrubStyle = {
	flowers: PlantImage.TeaTree,
	leaves: PlantImage.TeaTreeLeaves,
	stems: 5,
	spraysPerStem: 3,
	spraySize: 0.46,
	stemRadius: 0.007,
	spread: 0.22,
	sway: 0.02,
};

const groupTries = 20;
// A group's place is the best of a few that are clear, out of this many tried.
const placesPerGroup = 3;
const placeTries = 30;
const triesPerPlant = 6;
const rockSide = 0.35;
// A plant among the trees favours this distance from a trunk, clear of the room kept for discoveries at its foot.
const amongTrees = 2.2;

// The most of a species that one chunk can hold.
export function mostPerChunk(settings: Readonly<PlantsSettings>, species: PlantSpecies): number {
	return Math.ceil(settings[species].perChunk * (1 + settings.countSpread)) + 1;
}

type LayerSizes = Record<PlantLayer, number>;

// The most pieces of each kind that one plant of a species can have.
function mostPieces(species: PlantSpecies, settings: Readonly<PlantsSettings>): LayerSizes {
	const none: LayerSizes = { clumps: 0, fronds: 0, sprays: 0, stems: 0 };
	switch (species) {
		case PlantSpecies.SheOak:
			return { ...none, ...sheOakPieces };

		case PlantSpecies.SilverWattle:
			return { ...none, ...shrubPieces(wattle) };

		case PlantSpecies.TeaTree:
			return { ...none, ...shrubPieces(teaTree) };

		case PlantSpecies.CoralPea:
			return { ...none, ...coralPeaPieces(settings.coralPea.heightMax) };

		case PlantSpecies.Bracken:
			return { ...none, fronds: Math.min(settings.bracken.frondsMax, settings.bracken.frondsShown) };

		case PlantSpecies.Lomandra:
		case PlantSpecies.FlaxLily:
		case PlantSpecies.KangarooGrass:
		case PlantSpecies.Everlasting:
			return { ...none, clumps: 1 };
	}
}

// The most pieces of one kind that one chunk can draw.
export function plantCapacity(layer: PlantLayer, settings: Readonly<PlantsSettings>): number {
	return Object.values(PlantSpecies).reduce((sum, species) => {
		const { shown } = settings[species];
		return sum + Math.ceil(mostPerChunk(settings, species) * shown + 1) * mostPieces(species, settings)[layer];
	}, 0);
}

export function hasPlants(settings: Readonly<PlantsSettings>): boolean {
	return Object.values(PlantSpecies).some((species) => settings[species].perChunk > 0);
}

// The middle of a plant is thicker than its edges, which a mushroom can show through.
function covers({ columns }: Readonly<GrownPlant>, { x, y, z, height }: Readonly<MushroomInstance>, mushroomCover: number): boolean {
	return columns.some((column) =>
		column.low < y + height && column.high > y && Math.hypot(column.x - x, column.z - z) < column.radius * mushroomCover);
}

// Every other frond, or however many are wanted, so they still fan out all the way round.
function someFronds(fronds: readonly PlantFrond[], most: number): PlantFrond[] {
	const count = Math.min(fronds.length, most);
	return fronds.filter((_, index) => Math.floor((index * count) / fronds.length) !== Math.floor(((index - 1) * count) / fronds.length));
}

// Draws a share of each species, the same ones whenever the share is the same. A smaller share draws fewer of the same
// plants, so a change of quality level never moves one. A lower level grows fewer mushrooms, so they cannot decide
// where plants go. A plant that would cover one is not drawn instead.
function drawShown(
	random: SeededRandom,
	placed: readonly PlacedPlant[],
	mushrooms: readonly MushroomInstance[],
	settings: PlantsSettings,
): PlantLayers {
	const layers = emptyLayers();
	for (const species of Object.values(PlantSpecies)) {
		const stream = random.fork(species);
		const ranked = placed
			.filter(({ site }) => site.species === species)
			.map(({ plant }) => ({ plant, rank: stream.next() }))
			.sort((a, b) => a.rank - b.rank);
		const count = Math.floor(ranked.length * settings[species].shown + stream.next());
		for (const { plant } of ranked.slice(0, count)) {
			if (mushrooms.some((mushroom) => covers(plant, mushroom, settings.mushroomCover)))
				continue;

			layers.clumps.push(...plant.clumps);
			layers.fronds.push(...someFronds(plant.fronds, settings.bracken.frondsShown));
			layers.sprays.push(...plant.sprays);
			layers.stems.push(...plant.stems);
		}
	}
	return layers;
}

function inOwnChunk({ chunk }: PlantBed, plant: Readonly<GrownPlant>, x: number, z: number, along: number): boolean {
	const reach = reachOf(plant, x, z);
	return along - reach >= chunk.start && along + reach <= chunk.end;
}

function grow(
	bed: PlantBed,
	species: Exclude<PlantSpecies, PlantSpecies.CoralPea>,
	x: number,
	y: number,
	z: number,
	height: number,
	flowering: boolean,
): GrownPlant {
	const { random, settings } = bed;
	const at = vec3(x, y, z);
	const { wind } = settings[species];
	switch (species) {
		case PlantSpecies.SheOak:
			return growSheOak(random, at, height, wind);

		case PlantSpecies.SilverWattle:
			return growShrub(random, at, height, wattle, flowering, wind);

		case PlantSpecies.TeaTree:
			return growShrub(random, at, height, teaTree, flowering, wind);

		case PlantSpecies.Bracken:
			return growBracken(random, at, height, { min: settings.bracken.frondsMin, max: settings.bracken.frondsMax }, wind);

		case PlantSpecies.Lomandra:
			return growClump(random, at, PlantImage.Lomandra, height, wind);

		case PlantSpecies.FlaxLily:
			return growClump(random, at, PlantImage.FlaxLily, height, wind);

		case PlantSpecies.KangarooGrass:
			return growClump(random, at, PlantImage.KangarooGrass, height, wind);

		case PlantSpecies.Everlasting:
			return growClump(random, at, PlantImage.Everlasting, height, wind);
	}
}

// Each plant is grown from its own stream, so trying a place that turns out not to fit changes nothing else.
function tryPlant(bed: PlantBed, species: Exclude<PlantSpecies, PlantSpecies.CoralPea>, x: number, z: number, about: number): boolean {
	const { random, ground, location, sample, settings, grid, near } = bed;
	const { heightMin, heightMax, distanceMin, distanceMax } = settings[species];
	const habit = habits[species];
	const height = random.range(heightMin, heightMax);
	const flowering = random.chance(flowerShareOf(settings, species));
	const stream = { ...bed, random: random.fork(`${random.nextSeed()}`) };
	const y = ground.groundHeightAt(x, z, about - groundSearch, about + groundSearch, location);
	const along = location.along;
	const foot = habit.foot * height;
	if (!grid.isClear({ x, z, radius: foot, low: y, high: y + height * 0.5 }) || !standsApart(bed, x, z, habit.spread * height))
		return false;

	const fromTrail = distanceFromTrail(bed, x, z, along);
	if (fromTrail < distanceMin || fromTrail > distanceMax)
		return false;
	if (!clearOfTrunks(near.trees, x, z, foot) || !clearOfTrailFeatures(near, x, z, foot))
		return false;
	if (habit.low && isBehindTuft(near.plantTufts, { x, z, height, foot }, ground.trail.sample(along, sample), settings))
		return false;

	const plant = grow(stream, species, x, y, z, height, flowering);
	if ((habit.large && !inOwnChunk(bed, plant, x, z, along)) || !fits(bed, species, plant, y, along, null))
		return false;

	add(bed, species, vec3(x, y, z), height, habit.spread * height, plant);
	return true;
}

function flowerShareOf(settings: PlantsSettings, species: PlantSpecies): number {
	if (species === PlantSpecies.SilverWattle || species === PlantSpecies.TeaTree)
		return settings[species].flowerShare;
	return 0;
}

interface GroupPlace {
	x: number;
	z: number;
	along: number;
	score: number;
}

function nearestTrunk(bed: PlantBed, x: number, z: number): number {
	let nearest = Infinity;
	for (const tree of bed.around.trees)
		nearest = Math.min(nearest, (tree.x - x) ** 2 + (tree.z - z) ** 2);
	return Math.sqrt(nearest);
}

function scoreOf(bed: PlantBed, favours: Favours, x: number, z: number, along: number): number {
	switch (favours) {
		case Favours.Open:
			return nearestTrunk(bed, x, z);

		case Favours.Trees:
			return -Math.abs(nearestTrunk(bed, x, z) - amongTrees);

		case Favours.HighGround:
			return bed.ground.groundHeightAt(x, z, along - groundSearch, along + groundSearch, bed.location);

		case Favours.LowGround:
			return -bed.ground.groundHeightAt(x, z, along - groundSearch, along + groundSearch, bed.location);

		case Favours.Anywhere:
		case Favours.Rocks:
			return bed.random.next();
	}
}

// Whether there is room at a place for the middle of a typical plant of the species. Where there is not, few of a
// group would fit, so trying them would be wasted.
function isPlaceClear(bed: PlantBed, species: PlantSpecies, x: number, z: number, along: number): boolean {
	const { heightMin, heightMax } = bed.settings[species];
	const height = (heightMin + heightMax) / 2;
	const y = bed.ground.groundHeightAt(x, z, along - groundSearch, along + groundSearch, bed.location);
	return bed.grid.isClear({ x, z, radius: habits[species].foot * height, low: y, high: y + height * 0.5 });
}

// The chunk's rocks that a group of the species could grow beside, at a distance from the trail that it allows.
export function rocksBeside(
	ground: GroundSurface,
	chunk: Pick<ForestChunk, "rocks" | "start" | "end">,
	{ distanceMin, distanceMax }: Readonly<Pick<SpeciesSettings, "distanceMin" | "distanceMax">>,
): RockInstance[] {
	return chunk.rocks.filter((rock) => {
		const reach = rock.size + rockSide;
		const fromTrail = ground.trail.distanceTo(rock.x, rock.z, chunk.start - windingReach, chunk.end + windingReach);
		return fromTrail >= distanceMin + reach && fromTrail <= distanceMax + reach;
	});
}

// Beside one of the rocks, for a species that favours them, and otherwise the best of a few clear places.
function chooseGroupPlace(bed: PlantBed, species: PlantSpecies, rocks: readonly RockInstance[]): GroupPlace | null {
	const { random, ground, chunk, settings, location, sample } = bed;
	const { distanceMin, distanceMax, edgeBias } = settings[species];
	const { favours } = habits[species];
	if (rocks.length > 0 && random.chance(settings.rockChance)) {
		const rock = random.pick(rocks);
		const turn = random.range(0, Math.PI * 2);
		const x = rock.x + Math.cos(turn) * (rock.size + rockSide);
		const z = rock.z + Math.sin(turn) * (rock.size + rockSide);
		ground.trail.locate(x, z, chunk.start - groundSearch, chunk.end + groundSearch, location);
		return { x, z, along: location.along, score: 0 };
	}

	let best: GroupPlace | null = null;
	let clear = 0;
	for (let i = 0; i < placeTries && clear < placesPerGroup; i++) {
		const along = random.range(chunk.start, chunk.end);
		const lateral = random.towardsMin(distanceMin, distanceMax, edgeBias * 2) * (random.chance(0.5) ? 1 : -1);
		const { x, z } = ground.trail.pointAt(along, lateral, sample);
		bed.checks++;
		if (!isPlaceClear(bed, species, x, z, along))
			continue;

		clear++;
		const score = scoreOf(bed, favours, x, z, along);
		if (!best || score > best.score)
			best = { x, z, along, score };
	}
	return best;
}

function* placeSpecies(bed: PlantBed, species: Exclude<PlantSpecies, PlantSpecies.CoralPea>): Generator<void, void> {
	const { random, settings } = bed;
	const { perChunk, groupMin, groupMax, groupRadius } = settings[species];
	let left = countFor(random, perChunk, settings.countSpread);
	const rocks = habits[species].favours === Favours.Rocks ? rocksBeside(bed.ground, bed.chunk, settings[species]) : [];
	for (let group = 0; group < groupTries && left > 0; group++) {
		const place = chooseGroupPlace(bed, species, rocks);
		if (!place)
			break;

		bed.near = within([bed.around], place.x, place.z, groupRadius + longestReach, settings.hidingReach);
		const size = Math.min(left, random.int(groupMin, groupMax));
		let placed = 0;
		for (let attempt = 0; attempt < size * triesPerPlant && placed < size; attempt++) {
			const turn = random.range(0, Math.PI * 2);
			const out = groupRadius * Math.sqrt(random.next());
			if (tryPlant(bed, species, place.x + Math.cos(turn) * out, place.z + Math.sin(turn) * out, place.along))
				placed++;
			yield* pause(bed);
		}
		left -= placed;
	}
}

// Places a chunk's native plants around everything else in it and the chunks beside it, a part at a time. Each species
// has a stream of its own. Nothing else is placed after the plants or depends on them.
export function* placePlants(
	worldSeed: number,
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	nearby: readonly ForestChunk[],
	settings: PlantsSettings,
	sparkFloor: number,
): Generator<void, ChunkPlants> {
	const sample: TrailSample = { x: 0, z: 0, heading: 0 };
	const placed: PlacedPlant[] = [];
	const grid = yield* prepareGrid(ground, chunk, nearby, settings, sample);
	yield;
	const middle = ground.trail.sample((chunk.start + chunk.end) / 2, sample);
	const reach = (chunk.end - chunk.start) / 2 + furthestPlant(settings) + gridMargin;
	const around = within(nearby, middle.x, middle.z, reach, settings.hidingReach);
	for (const species of Object.values(PlantSpecies)) {
		const bed: PlantBed = {
			worldSeed,
			random: random.fork(species),
			ground,
			chunk,
			around,
			near: around,
			settings,
			sparkFloor,
			grid,
			placed,
			checks: 0,
			location: { along: 0, lateral: 0 },
			sample,
		};
		if (species === PlantSpecies.CoralPea)
			yield* placeCoralPeas(bed);
		else
			yield* placeSpecies(bed, species);
		yield;
	}
	const mushrooms = nearby.flatMap((near) => near.mushrooms);
	return { ...drawShown(random.fork("shown"), placed, mushrooms, settings), sites: placed.map(({ site }) => site) };
}
