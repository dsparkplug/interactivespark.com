import type { RootInstance, TreeInstance } from "./ForestChunk";
import type { ShelterScene } from "./ShelterScene";
import type { WebSite } from "./WebSite";

export enum DiscoveryType {
	Kangaroo = "kangaroo",
	Koala = "koala",
	Possum = "possum",
	Goanna = "goanna",
	MountainBike = "mountainBike",
	Biker = "biker",
	Hiker = "hiker",
	Tent = "tent",
	Wombat = "wombat",
	Echidna = "echidna",
	Frogmouth = "frogmouth",
	Boobook = "boobook",
	Lyrebird = "lyrebird",
	SugarGlider = "sugarGlider",
	Cockatoo = "cockatoo",
	RedBellyBlackSnake = "redBellyBlackSnake",
	Emu = "emu",
	CrimsonRosella = "crimsonRosella",
	GardenOrbWeaver = "gardenOrbWeaver",
	Music = "music",
	ShadowPassenger = "shadowPassenger",
	BogongMoths = "bogongMoths",
	BurningAirman = "burningAirman",
	Yowie = "yowie",
}

// The types that play a scene in a bus shelter. Kept here rather than read from their definitions so the URL parser
// in the main bundle can use it.
export const shelterTypes: ReadonlySet<DiscoveryType> = new Set([
	DiscoveryType.ShadowPassenger,
	DiscoveryType.BogongMoths,
	DiscoveryType.BurningAirman,
	DiscoveryType.Yowie,
]);

// How a placed model is turned. Profile shows its side to the camera, Front shows its face, Anchor follows the
// anchor's facing (towards the trail), and Branch runs it along the branch it stands on. AcrossBranch faces it out
// from its branch on the camera's side. AgainstTree shows its face as far as it can while keeping the tree it leans on
// behind it.
export enum ModelOrientation {
	Profile = "profile",
	Front = "front",
	Anchor = "anchor",
	Branch = "branch",
	AcrossBranch = "acrossBranch",
	AgainstTree = "againstTree",
}

// The side of a model that faces the visitor, for one whose sides differ or whose head is turned. The model is mirrored
// across Z when the visitor stands on its other side.
export enum Mirroring {
	ShowMinusZ = "showMinusZ",
	ShowPlusZ = "showPlusZ",
}

export enum AnchorKind {
	Ground = "ground",
	TreeBase = "treeBase",
	TrunkHigh = "trunkHigh",
	Branch = "branch",
	Clearing = "clearing",
	Web = "web",
	Roadside = "roadside",
}

// What placed a discovery: a pause, beyond the growing light, or travel, as a faint cue ahead on the trail.
export enum DiscoveryOrigin {
	Pause = "pause",
	Travel = "travel",
}

// Where a discovery on show is in its life. A pause places one hidden in the dark, and travel places an unnoticed cue.
// Either is revealed once the visitor attends to it and the torch shows it, and leaves once they move on.
export enum DiscoveryPhase {
	// A travel cue the visitor has not yet stopped for or pointed at. It waits to be passed.
	Unnoticed = "unnoticed",
	// A travel cue the visitor has stopped for or pointed at, not yet revealed. It still waits to be passed.
	Noticed = "noticed",
	// A pause discovery waiting in the dark to be revealed.
	Hidden = "hidden",
	Revealed = "revealed",
	// A revealed discovery the visitor moved on from, which goes once the dark closes over it.
	Leaving = "leaving",
	// A pause discovery the visitor moved on from before it was revealed, which goes once the dark closes over it.
	LeavingUnrevealed = "leavingUnrevealed",
	// A travel cue released before it was revealed, which fades out where it is.
	Fading = "fading",
	// A discovery that has put the light out, which the director removes once it is dark.
	Vanishing = "vanishing",
}

export enum DepthBand {
	Foreground = "foreground",
	Midground = "midground",
	Background = "background",
}

// The way a branch runs from the trunk out to its tip: a yaw in the same sense as an anchor's facing, and its rise.
export interface BranchDirection {
	yaw: number;
	pitch: number;
}

// A plausible spot for a discovery, generated with each forest chunk. Facing is a yaw that turns the discovery
// towards the trail. A spot on or beside a tree records that tree, so placement can let the discovery touch it.
export interface DiscoveryAnchor {
	kind: AnchorKind;
	x: number;
	y: number;
	z: number;
	facing: number;
	along: number;
	fromTrail: number;
	branch?: BranchDirection;
	tree?: TreeInstance;
	// On a living branch, its index in the tree's form. A seat on a dead stub has none.
	limb?: number;
	// The dead stub a seat is on, if it is on one.
	perch?: RootInstance;
	// Where the web hangs, on a web anchor, which lies at its hub.
	web?: WebSite;
}

// A species' body as the light rules see it, in metres at scale 1: how far below and above its anchor it reaches, and
// how far it surely reaches to each side of its middle whichever way it is turned.
export interface BodyShape {
	bottom: number;
	top: number;
	side: number;
}

export interface ActiveDiscovery {
	id: number;
	type: DiscoveryType;
	x: number;
	y: number;
	z: number;
	facing: number;
	branch?: BranchDirection;
	web?: WebSite;
	scale: number;
	seed: number;
	origin: DiscoveryOrigin;
	body: Readonly<BodyShape>;
	phase: DiscoveryPhase;
	// How much of its eyeshine is left, from 1 down to 0 as a cue that leaves unrevealed fades out.
	eyeshineLeft: number;
	// The scene inside a bus shelter, for a discovery that plays one.
	scene?: ShelterScene;
}

export function isRevealed(active: Readonly<ActiveDiscovery>): boolean {
	return active.phase === DiscoveryPhase.Revealed || active.phase === DiscoveryPhase.Leaving;
}

// A departing discovery no longer holds the slot, so another may be placed.
export function isDeparting(active: Readonly<ActiveDiscovery>): boolean {
	return active.phase === DiscoveryPhase.Leaving
		|| active.phase === DiscoveryPhase.LeavingUnrevealed
		|| active.phase === DiscoveryPhase.Fading;
}
