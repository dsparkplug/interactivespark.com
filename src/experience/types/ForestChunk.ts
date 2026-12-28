import type { DiscoveryAnchor } from "./Discovery";
import type { ChunkPlants } from "./Plants";
import type { SignShape } from "./SignShape";

export interface TreeInstance {
	along: number;
	x: number;
	y: number;
	z: number;
	height: number;
	girth: number;
	rotation: number;
	leanX: number;
	leanZ: number;
	form: number;
	tint: number;
}

export interface CanopyInstance {
	x: number;
	y: number;
	z: number;
	size: number;
	rotation: number;
	tilt: number;
	tint: number;
	// The tree it hangs from, whose sway it follows, and its hang point's share of that sway.
	treeX: number;
	treeZ: number;
	swayHeight: number;
}

export interface RockInstance {
	x: number;
	y: number;
	z: number;
	size: number;
	squash: number;
	rotation: number;
	form: number;
	tint: number;
}

export interface GrassInstance {
	x: number;
	y: number;
	z: number;
	height: number;
	rotation: number;
	tint: number;
}

// A ghost fungus, standing at the foot of its stem. It turns by `rotation` about the vertical to face away from its
// wood, and tips its cap up by `tilt`.
export interface FungusInstance {
	x: number;
	y: number;
	z: number;
	size: number;
	rotation: number;
	tilt: number;
	tint: number;
	phase: number;
}

// The faint light around a ghost fungus cluster, standing at the foot of the bark and turned by `rotation` about the
// vertical to face away from the wood. It shares its cluster's phase, so the two breathe together.
export interface FungusPoolInstance {
	x: number;
	y: number;
	z: number;
	rotation: number;
	radius: number;
	phase: number;
}

// The stump of a felled or fallen eucalypt: a short trunk with a flared foot and a sawn top. Its radius is at the cut,
// and `along` is how far along the trail it stands, for finding the ground beside it.
export interface StumpInstance {
	x: number;
	y: number;
	z: number;
	along: number;
	radius: number;
	height: number;
	rotation: number;
	tint: number;
}

// A tapering length of wood: a tree root crossing the trail, or a dead stub on a trunk. Its length runs along local X,
// thick end first, centred on its position.
export interface RootInstance {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	length: number;
	radius: number;
	tint: number;
}

// A sawn timber: a box with its length along local X, turned by yaw, then pitched about its width and rolled about
// its length.
export interface TimberInstance {
	x: number;
	y: number;
	z: number;
	yaw: number;
	pitch: number;
	roll: number;
	length: number;
	height: number;
	width: number;
	tint: number;
}

// One flat piece of a trail marker: the plate, the difficulty symbol or the arrow. Its face points along local +Z,
// turned by yaw and spun in its own plane.
export interface SignInstance {
	x: number;
	y: number;
	z: number;
	yaw: number;
	spin: number;
	width: number;
	height: number;
	depth: number;
	shape: SignShape;
	colour: number;
}

// A vermilion grisette, standing on the ground. Its model is one unit tall, so height scales it uniformly.
export interface MushroomInstance {
	x: number;
	y: number;
	z: number;
	height: number;
	rotation: number;
	tiltX: number;
	tiltZ: number;
	tint: number;
}

export interface ForestChunk {
	index: number;
	seed: number;
	start: number;
	end: number;
	trees: TreeInstance[];
	canopy: CanopyInstance[];
	rocks: RockInstance[];
	stumps: StumpInstance[];
	grass: GrassInstance[];
	// The tufts that plants must not be hidden behind, the same ones at every quality level, drawn or not.
	plantTufts: GrassInstance[];
	anchors: DiscoveryAnchor[];
	fungi: FungusInstance[];
	fungusPools: FungusPoolInstance[];
	mushrooms: MushroomInstance[];
	roots: RootInstance[];
	perches: RootInstance[];
	timber: TimberInstance[];
	markerPosts: TimberInstance[];
	signs: SignInstance[];
	plants: ChunkPlants;
}
