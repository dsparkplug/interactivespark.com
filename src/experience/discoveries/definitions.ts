import type { DiscoverySettings } from "../config/schema";
import { AnchorKind, DepthBand, DiscoveryType } from "../types/Discovery";
import { airmanStirTime } from "./airmanRoute";
import { mothLeavingTime, mothReach, mothStirTime } from "./bogongMoths";
import {
	campfireHasRoom,
	campfireNotBehindPlants,
	hasRoom,
	inDepthBands,
	inView,
	notBehindPlants,
	onAnchorKinds,
	type PlacementRule,
	shelterInSight,
	shelterInSightAhead,
	webInSight,
	withinCueBand,
	withinMusicReach,
	withinSight,
	withinTorchBand,
} from "./placement";

// A self-lit discovery needs no torch to reveal it, so it is placed without the torch or cue band, and a cue is glimpsed
// from further off than a pause would place it, so its rules leave out the depth bands. "Two ways a discovery appears"
// in docs/guides/DISCOVERIES.md explains both. The room check and then the check
// for plants in the way are the costliest rules, so they always run last.
export interface DiscoveryDefinition {
	kinds: readonly AnchorKind[];
	rules: readonly PlacementRule[];
	cueRules: readonly PlacementRule[];
	selfLit: boolean;
	cue: boolean;
	// A discovery inside a bus shelter plays a scene, which is found once it starts to play.
	scene?: SceneDefinition;
}

export interface SceneDefinition {
	// How long the scene stirs, once the torch has lit the inside, before it plays.
	stirTime: (settings: Readonly<DiscoverySettings>) => number;
	// A scene that follows the spark once it stirs keeps its shelter, even as the visitor moves on, until the spark is
	// further than `reach` across the ground from it, given how far it was when the scene stirred, and then for
	// `leaving` seconds of motion time.
	follows?: SceneFollowing;
	// A scene with a figure that runs from the shelter has its route worked out as it starts to stir.
	runs?: boolean;
	// A scene that puts the light out, as the Yowie does, is removed in the dark rather than revealed, and is found as
	// it goes.
	vanishes?: boolean;
	// The furthest from the visitor its shelter may stand, where nearer than the shelters' own limit.
	farthest?: (settings: Readonly<DiscoverySettings>) => number;
	// The scene that comes as the visitor's first bus shelter, because its story introduces the shelters.
	first?: boolean;
}

export interface SceneFollowing {
	reach: (settings: Readonly<DiscoverySettings>, stirDistance: number) => number;
	leaving: (settings: Readonly<DiscoverySettings>) => number;
}

interface DefinitionOptions {
	// Whether it can appear as a travel cue; true unless said otherwise.
	cue?: boolean;
	// Rules of its own, checked before the room check.
	extra?: readonly PlacementRule[];
}

function definition(kinds: readonly AnchorKind[], bands: readonly DepthBand[], options: DefinitionOptions = {}): DiscoveryDefinition {
	const extra = options.extra ?? [];
	return {
		kinds,
		rules: [onAnchorKinds(kinds), inDepthBands(bands), inView, withinTorchBand, ...extra, hasRoom, notBehindPlants],
		cueRules: [onAnchorKinds(kinds), inView, withinCueBand, ...extra, hasRoom, notBehindPlants],
		selfLit: false,
		cue: options.cue ?? true,
	};
}

interface SelfLitOptions {
	// Room and view checks of its own, each run after the general one of its kind.
	room?: readonly PlacementRule[];
	view?: readonly PlacementRule[];
}

function selfLitDefinition(
	kinds: readonly AnchorKind[],
	bands: readonly DepthBand[],
	options: SelfLitOptions = {},
): DiscoveryDefinition {
	const room = options.room ?? [];
	const view = options.view ?? [];
	const rules = [onAnchorKinds(kinds), inDepthBands(bands), inView, withinSight, hasRoom, ...room, notBehindPlants, ...view];
	return { kinds, rules, cueRules: rules, selfLit: true, cue: false };
}

// A bus shelter has no eyes to glint, so it is never picked as a travel cue. An overdue one is placed ahead by its cue
// rules, where the visitor will be able to stop and see into it.
function shelterDefinition(scene: SceneDefinition): DiscoveryDefinition {
	const kinds = [AnchorKind.Roadside];
	const shelter = definition(kinds, [DepthBand.Foreground, DepthBand.Midground], { cue: false, extra: [shelterInSight] });
	const cueRules = [onAnchorKinds(kinds), inView, withinCueBand, shelterInSightAhead, hasRoom, notBehindPlants];
	return { ...shelter, cueRules, scene };
}

// Where each discovery can plausibly appear. Placement is always constrained by context: a koala only ever clings
// to a trunk, a tent only appears in a distant clearing.
export const discoveryDefinitions: Record<DiscoveryType, DiscoveryDefinition> = {
	[DiscoveryType.Kangaroo]: definition([AnchorKind.Ground], [DepthBand.Midground, DepthBand.Background]),
	[DiscoveryType.Koala]: definition([AnchorKind.TrunkHigh], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Possum]: definition([AnchorKind.Branch], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Goanna]: definition([AnchorKind.Ground], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.MountainBike]: definition([AnchorKind.TreeBase], [DepthBand.Foreground, DepthBand.Midground], { cue: false }),
	[DiscoveryType.Biker]: definition([AnchorKind.TreeBase], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Hiker]: definition([AnchorKind.Ground, AnchorKind.Clearing], [DepthBand.Midground, DepthBand.Background]),
	[DiscoveryType.Tent]: selfLitDefinition(
		[AnchorKind.Clearing],
		[DepthBand.Background],
		{ room: [campfireHasRoom], view: [campfireNotBehindPlants] },
	),
	[DiscoveryType.Wombat]: definition([AnchorKind.Ground], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Echidna]: definition([AnchorKind.Ground], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Frogmouth]: definition([AnchorKind.Branch], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Boobook]: definition([AnchorKind.Branch], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Lyrebird]: definition([AnchorKind.Ground], [DepthBand.Midground]),
	[DiscoveryType.SugarGlider]: definition([AnchorKind.TrunkHigh], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Cockatoo]: definition([AnchorKind.Branch], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.RedBellyBlackSnake]: definition([AnchorKind.Ground], [DepthBand.Foreground, DepthBand.Midground]),
	[DiscoveryType.Emu]: definition([AnchorKind.Ground], [DepthBand.Midground, DepthBand.Background]),
	[DiscoveryType.CrimsonRosella]: definition([AnchorKind.Branch], [DepthBand.Foreground, DepthBand.Midground], { cue: false }),
	[DiscoveryType.GardenOrbWeaver]: definition(
		[AnchorKind.Web],
		[DepthBand.Foreground, DepthBand.Midground],
		{ cue: false, extra: [webInSight] },
	),
	[DiscoveryType.Music]: definition(
		[AnchorKind.Ground, AnchorKind.TreeBase],
		[DepthBand.Midground],
		{ extra: [withinMusicReach] },
	),
	[DiscoveryType.ShadowPassenger]: shelterDefinition({ stirTime: (settings) => settings.shadow.followDelay, first: true }),
	[DiscoveryType.BogongMoths]: shelterDefinition({
		stirTime: (settings) => mothStirTime(settings.moths),
		follows: {
			reach: (settings, stirDistance) => mothReach(stirDistance, settings.moths),
			leaving: (settings) => mothLeavingTime(settings.moths),
		},
	}),
	[DiscoveryType.BurningAirman]: shelterDefinition({ stirTime: (settings) => airmanStirTime(settings.airman), runs: true }),
	[DiscoveryType.Yowie]: shelterDefinition({
		stirTime: (settings) => settings.yowie.waitTime,
		vanishes: true,
		farthest: (settings) => settings.yowie.reach,
	}),
};
