import type { ExperienceConfig } from "../config/schema";
import type { ForestChunk } from "../types/ForestChunk";
import { PlantSpecies } from "../types/Plants";
import { couldHoldTent, eyesAlong, furthestTent, keepSpotClear, keepTentInView } from "./discoveryViews";
import type { GroundSurface } from "./GroundSurface";
import { type GridArea, KeepClearGrid } from "./KeepClearGrid";
import { type TrailSample, windingReach } from "./TrailCurve";

type PlantsSettings = ExperienceConfig["plants"];

// How many spots are kept clear in one step of building a chunk.
const spotsPerStep = 60;
// No discovery, with its campfire, reaches further than this from its spot.
const widestSpot = 4;
// How far past the furthest a plant can stand the grid reaches, for the plant's own width and its group's.
export const gridMargin = 6;
const floorMargin = 1.5;
const floorSpacing = 4;
export const fungusRoom = 0.35;

// How many chunks either way a chunk needs to know about, to keep its plants clear of what is in them.
export function chunksSeen(chunkLength: number): number {
	return Math.ceil(windingReach / chunkLength);
}

export function furthestPlant(settings: Readonly<PlantsSettings>): number {
	return Math.max(...Object.values(PlantSpecies).map((species) => settings[species].distanceMax));
}

function gridArea(ground: GroundSurface, chunk: ForestChunk, reach: number, sample: TrailSample): GridArea {
	const area: GridArea = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
	for (let along = chunk.start; along <= chunk.end; along++) {
		ground.trail.sample(along, sample);
		area.minX = Math.min(area.minX, sample.x - reach);
		area.minZ = Math.min(area.minZ, sample.z - reach);
		area.maxX = Math.max(area.maxX, sample.x + reach);
		area.maxZ = Math.max(area.maxZ, sample.z + reach);
	}
	return area;
}

function distanceToArea(area: Readonly<GridArea>, x: number, z: number): number {
	return Math.hypot(Math.max(0, area.minX - x, x - area.maxX), Math.max(0, area.minZ - z, z - area.maxZ));
}

function lowestGround(ground: GroundSurface, chunk: ForestChunk, reach: number): number {
	let lowest = Infinity;
	for (let along = chunk.start; along <= chunk.end; along += floorSpacing) {
		for (let lateral = -reach; lateral <= reach; lateral += floorSpacing)
			lowest = Math.min(lowest, ground.heightAtTrail(along, lateral));
	}
	return lowest - floorMargin;
}

// The grid that keeps a chunk's plants out of every discovery's room, the views of the clearings that could hold a
// tent, and the ghost fungi, made a part at a time.
export function* prepareGrid(
	ground: GroundSurface,
	chunk: ForestChunk,
	nearby: readonly ForestChunk[],
	settings: PlantsSettings,
	sample: TrailSample,
): Generator<void, KeepClearGrid> {
	const reach = furthestPlant(settings) + gridMargin;
	const area = gridArea(ground, chunk, reach, sample);
	const grid = new KeepClearGrid(area, lowestGround(ground, chunk, reach));
	yield;

	const eyes = eyesAlong(ground, chunk.start - windingReach - furthestTent, chunk.end + windingReach);
	yield;

	let marked = 0;
	for (const near of nearby) {
		for (const anchor of near.anchors) {
			const away = distanceToArea(area, anchor.x, anchor.z);
			if (away <= furthestTent && couldHoldTent(anchor, nearby))
				keepTentInView(grid, anchor, near, eyes);
			if (away > widestSpot)
				continue;

			keepSpotClear(grid, anchor, near);
			marked++;
			if (marked % spotsPerStep === 0)
				yield;
		}
	}
	for (const { fungi } of nearby) {
		for (const { x, y, z } of fungi)
			grid.markColumn({ x, z, radius: fungusRoom, low: y - fungusRoom, high: y + fungusRoom });
	}
	return grid;
}
