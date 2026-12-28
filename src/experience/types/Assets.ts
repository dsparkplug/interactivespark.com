import type { Texture } from "three/webgpu";

export enum TextureSet {
	SmoothBark = "bark_bluegum",
	RoughBark = "eucalyptus_bark",
	LeafLitter = "forest_leaves_04",
	TrailDirt = "forest_ground_04",
	Sandstone = "rock_pitted_mossy",
}

export enum TextureMap {
	Colour = "colour",
	Normal = "normal",
	Arm = "arm",
}

// In the order of their cells in the plant atlas.
export enum PlantImage {
	Bracken = "bracken",
	SilverWattle = "silverWattle",
	SilverWattleLeaves = "silverWattleLeaves",
	Lomandra = "lomandra",
	SheOak = "sheOak",
	TeaTree = "teaTree",
	TeaTreeLeaves = "teaTreeLeaves",
	KangarooGrass = "kangarooGrass",
	Everlasting = "everlasting",
	CoralPea = "coralPea",
	FlaxLily = "flaxLily",
}

export enum ModelName {
	Bat = "bat",
	Hiker = "hiker",
	FemaleHiker = "femaleHiker",
	Kangaroo = "kangaroo",
	Wombat = "wombat",
	Cockatoo = "cockatoo",
	MountainBike = "mountainBike",
	Goanna = "goanna",
	Lyrebird = "lyrebird",
	Possum = "possum",
	Koala = "koala",
	Echidna = "echidna",
	SugarGlider = "sugarGlider",
	Frogmouth = "frogmouth",
	Boobook = "boobook",
	Biker = "biker",
	VermilionGrisette = "vermilionGrisette",
	Gramophone = "gramophone",
	RedBellyBlackSnake = "redBellyBlackSnake",
	Emu = "emu",
	CrimsonRosella = "crimsonRosella",
	GardenOrbWeaver = "gardenOrbWeaver",
	Airman = "airman",
	Yowie = "yowie",
}

export enum ModelDimension {
	Height = "height",
	Length = "length",
}

// Axes of a model standing upright with its head along +X.
export enum ModelAxis {
	Forward = "forward",
	Up = "up",
	Side = "side",
}

export type TextureTriple = readonly [colour: Texture, normal: Texture, arm: Texture];
