import type { ExperienceConfig } from "../config/schema";
import type { Vec3 } from "../shared/vec3";
import type { ForestChunk, RockInstance, StumpInstance } from "../types/ForestChunk";
import { type PlantSite, PlantSpecies } from "../types/Plants";
import { treeReach } from "./clearance";
import type { GroundSurface } from "./GroundSurface";
import type { KeepClearGrid } from "./KeepClearGrid";
import type { GrownPlant } from "./plantForms";
import type { SeededRandom } from "./seededRandom";
import type { TrailLocation, TrailSample } from "./TrailCurve";

export type PlantsSettings = ExperienceConfig["plants"];

// The ground a species favours when it has a choice of places for a group.
export enum Favours {
	Anywhere = "anywhere",
	Open = "open",
	Trees = "trees",
	Rocks = "rocks",
	LowGround = "lowGround",
	HighGround = "highGround",
}

interface SpeciesHabit {
	favours: Favours;
	// How much room a plant's base takes up, and how far other plants' bases are kept from it, as shares of its height.
	foot: number;
	spread: number;
	// Large plants stay within their own chunk, because what the next one places is not known. A small plant may stand
	// nearer than its spread to one across the boundary, since keeping small plants in would leave a bare strip there.
	large: boolean;
	// Low plants must not be hidden behind a tuft of grass.
	low: boolean;
	// Grass-like clumps keep only the trail's clearance, as the grass does, so the spark may brush through their tips.
	grassLike: boolean;
}

export const habits: Record<PlantSpecies, SpeciesHabit> = {
	[PlantSpecies.SheOak]: { favours: Favours.HighGround, foot: 0.05, spread: 0.2, large: true, low: false, grassLike: false },
	[PlantSpecies.SilverWattle]: { favours: Favours.Anywhere, foot: 0.06, spread: 0.2, large: true, low: false, grassLike: false },
	[PlantSpecies.TeaTree]: { favours: Favours.LowGround, foot: 0.08, spread: 0.25, large: true, low: false, grassLike: false },
	[PlantSpecies.CoralPea]: { favours: Favours.Anywhere, foot: 0.02, spread: 0.1, large: false, low: false, grassLike: false },
	[PlantSpecies.Bracken]: { favours: Favours.Anywhere, foot: 0.15, spread: 0.3, large: false, low: false, grassLike: false },
	[PlantSpecies.Lomandra]: { favours: Favours.Rocks, foot: 0.2, spread: 0.4, large: false, low: true, grassLike: true },
	[PlantSpecies.FlaxLily]: { favours: Favours.Trees, foot: 0.2, spread: 0.35, large: false, low: true, grassLike: true },
	[PlantSpecies.KangarooGrass]: { favours: Favours.Open, foot: 0.15, spread: 0.3, large: false, low: true, grassLike: true },
	[PlantSpecies.Everlasting]: { favours: Favours.Open, foot: 0.2, spread: 0.5, large: false, low: true, grassLike: false },
};

// How many places and parts of plants are checked in one step of building a chunk.
const checksPerStep = 90;
export const groundSearch = 12;
// No rock or stump reaches further from its middle than this.
const biggestThing = 3;
// No part of a plant reaches further from its base than this, and no sphere around part of one is wider.
export const longestReach = 4;

// What plants must keep out of. A chunk is one, and so is the part of several chunks near some place.
type Surroundings = Pick<ForestChunk, "trees" | "rocks" | "stumps" | "perches" | "roots" | "timber" | "markerPosts" | "plantTufts">;

export interface PlacedPlant {
	site: PlantSite;
	plant: GrownPlant;
}

// What placing one species in a chunk works from, and what it has placed so far.
export interface PlantBed {
	worldSeed: number;
	random: SeededRandom;
	ground: GroundSurface;
	chunk: ForestChunk;
	// What is near enough to matter to anything in the chunk, and to the group being placed.
	around: Surroundings;
	near: Surroundings;
	settings: PlantsSettings;
	// Anything that reaches higher than this above the ground keeps out of the spark's way.
	sparkFloor: number;
	grid: KeepClearGrid;
	placed: PlacedPlant[];
	// How many places and parts of plants have been checked since the last step.
	checks: number;
	location: TrailLocation;
	sample: TrailSample;
}

export type Obstacle = RockInstance | StumpInstance;

// The surroundings within a distance of a place. Trees are kept from further off, for their branches, and tufts of grass
// as far off as they can hide a plant.
export function within(all: readonly Surroundings[], x: number, z: number, reach: number, hidingReach: number): Surroundings {
	const isNear = (far: number) => (thing: { x: number; z: number }): boolean =>
		Math.abs(thing.x - x) <= reach + far && Math.abs(thing.z - z) <= reach + far;
	return {
		trees: all.flatMap(({ trees }) => trees.filter((tree) => isNear(tree.height * treeReach + longestReach)(tree))),
		rocks: all.flatMap(({ rocks }) => rocks.filter(isNear(biggestThing))),
		stumps: all.flatMap(({ stumps }) => stumps.filter(isNear(biggestThing))),
		perches: all.flatMap(({ perches }) => perches.filter((perch) => isNear(perch.length)(perch))),
		roots: all.flatMap(({ roots }) => roots.filter((root) => isNear(root.length)(root))),
		timber: all.flatMap(({ timber }) => timber.filter((piece) => isNear(piece.length)(piece))),
		markerPosts: all.flatMap(({ markerPosts }) => markerPosts.filter(isNear(biggestThing))),
		plantTufts: all.flatMap(({ plantTufts }) => plantTufts.filter(isNear(hidingReach))),
	};
}

export function countFor(random: SeededRandom, perChunk: number, countSpread: number): number {
	return Math.floor(perChunk * random.range(1 - countSpread, 1 + countSpread) + random.next());
}

export function standsApart(bed: PlantBed, x: number, z: number, spread: number): boolean {
	return bed.placed.every(({ site }) => Math.hypot(site.x - x, site.z - z) >= site.spread + spread);
}

export function reachOf({ columns }: Readonly<GrownPlant>, x: number, z: number): number {
	return Math.max(...columns.map((column) => Math.hypot(column.x - x, column.z - z) + column.radius));
}

export function add(
	bed: PlantBed,
	species: PlantSpecies,
	{ x, y, z }: Readonly<Vec3>,
	height: number,
	spread: number,
	plant: GrownPlant,
): void {
	const { columns } = plant;
	bed.placed.push({ site: { species, x, y, z, height, spread, reach: reachOf(plant, x, z), columns }, plant });
}

// Ends the step once enough has been checked in it.
export function* pause(bed: PlantBed): Generator<void, void> {
	bed.checks++;
	if (bed.checks < checksPerStep)
		return;

	bed.checks = 0;
	yield;
}
