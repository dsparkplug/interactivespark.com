import type { PlantImage } from "./Assets";

// In the order they are placed, so the larger plants have first choice of the ground.
export enum PlantSpecies {
	SheOak = "sheOak",
	SilverWattle = "silverWattle",
	TeaTree = "teaTree",
	CoralPea = "coralPea",
	Bracken = "bracken",
	Lomandra = "lomandra",
	FlaxLily = "flaxLily",
	KangarooGrass = "kangarooGrass",
	Everlasting = "everlasting",
}

// A tussock or clump, drawn as crossed cards that stand on the ground. Its wind is its share of the grass's.
export interface PlantClump {
	image: PlantImage;
	x: number;
	y: number;
	z: number;
	height: number;
	rotation: number;
	tint: number;
	wind: number;
}

// A frond that rises from its base and arches over, in the direction of its yaw.
export interface PlantFrond {
	x: number;
	y: number;
	z: number;
	yaw: number;
	reach: number;
	height: number;
	width: number;
	tint: number;
	wind: number;
}

// How a piece moves with the plant it belongs to. Every piece of a plant shares its phase, from 0 to 1, and sways by a
// distance in metres.
export interface PlantSway {
	phase: number;
	distance: number;
}

// A card that grows away from the point where it joins its stem. Yaw is in the same sense as a discovery's facing,
// pitch is its rise, and roll turns it about its own length.
export interface PlantSpray {
	image: PlantImage;
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	roll: number;
	size: number;
	tint: number;
	wind: number;
	sway: PlantSway;
}

// A straight length of stem or trunk, from its thicker end. Its two ends sway by their own distances, so that a chain of
// them bends without coming apart.
export interface PlantStem {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	length: number;
	radius: number;
	tint: number;
	sway: PlantSway;
	tipSway: number;
}

export enum PlantLayer {
	Clumps = "clumps",
	Fronds = "fronds",
	Sprays = "sprays",
	Stems = "stems",
}

export interface PlantLayers {
	clumps: PlantClump[];
	fronds: PlantFrond[];
	sprays: PlantSpray[];
	stems: PlantStem[];
}

// An upright column around part of a plant, with room for its sway. A plant's columns hold everything it draws.
export interface PlantColumn {
	x: number;
	z: number;
	radius: number;
	low: number;
	high: number;
}

// Where a plant stands and what it fills, for keeping other things clear of it.
export interface PlantSite {
	species: PlantSpecies;
	x: number;
	y: number;
	z: number;
	// How tall it was grown, or for a coral pea how long its stem was meant to be.
	height: number;
	// How far from its base other plants' bases are kept, and how far from its base any part of it reaches.
	spread: number;
	reach: number;
	columns: PlantColumn[];
}

// The pieces to draw, and every plant's site. The quality level decides which plants are drawn but not which there are.
export interface ChunkPlants extends PlantLayers {
	sites: PlantSite[];
}
