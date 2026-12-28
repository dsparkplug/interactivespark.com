import type { ExperienceConfig } from "../config/schema";
import { clearInTrees, clearOfTrailFeatures, standsClear } from "../procedural/clearance";
import { campfireColumn, type Eye, webColumn } from "../procedural/discoveryViews";
import { clearOfPlants } from "../procedural/plantViews";
import type { SeededRandom } from "../procedural/seededRandom";
import { shelterStandsClear } from "../procedural/shelterSite";
import { inClearView, webInClearView, webStandsClear } from "../procedural/webClearance";
import { setVec3, type Vec3, vec3 } from "../shared/vec3";
import { lightSample } from "../simulation/LightShape";
import type { TrackGuide } from "../simulation/TrackGuide";
import { AnchorKind, type BodyShape, DepthBand, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import type { Viewport } from "../types/Viewport";
import { bodyCentre, distanceToBody, startlesEyes, type TorchLight, torchOnBody, torchOnWholeBody } from "./reach";
import { benchHeight } from "./shelterLayout";
import { campfireDistance, campfireRadius } from "./tentLayout";

// The trail as the visitor sees it during the placement attempt under way, for judging a spot by where it appears on
// screen.
export interface ScreenTrack {
	guide: Pick<TrackGuide, "clearOfTrack">;
	viewport: Readonly<Viewport>;
	travel: ExperienceConfig["travel"];
}

// A cue is placed by its distance from the moving spark: beyond the glow, and near enough for its eyes to catch the
// beam.
export interface CueBand {
	spark: Vec3;
	nearest: number;
	farthest: number;
}

// A pause discovery is placed by the torch: the light now, the light settled in the state before
// the species' minimum pause or null when that state is moving, the light settled after a long pause, the brightness
// that would show a body too soon, and the brightness that finds this species, which is at least as much.
export interface TorchBand {
	now: Readonly<TorchLight>;
	before: Readonly<TorchLight> | null;
	settled: Readonly<TorchLight>;
	lit: number;
	found: number;
}

export interface PlacementContext {
	camera: Vec3;
	forward: Vec3;
	// Where the camera will have coasted to once the visitor has stopped.
	restingView: Vec3;
	// Each band is filled only for the kind of discovery being placed, which alone reads it.
	cueBand: CueBand;
	torchBand: TorchBand;
	foregroundDistance: number;
	backgroundDistance: number;
	sightReach: number;
	halfFov: number;
	halfFovVertical: number;
	viewMargin: number;
	viewMarginAbove: number;
	scale: number;
	// The species' body, which the torch must light somewhere to reveal it.
	body: Readonly<BodyShape>;
	largestScale: number;
	// The radius of a circle that holds the species however it is turned, at its largest scale.
	footprint: number;
	// How far out from the bark a trunk anchor puts the middle of the species.
	trunkClearance: number;
	perchClearance: number;
	// How square to a web the visitor must be, as a cosine, and how near to it and far from it they may be.
	webFacing: number;
	musicTrailReach: number;
	webNearDistance: number;
	webFarDistance: number;
	// The same for the opening of a bus shelter, and the room kept round its wall.
	shelterFacing: number;
	shelterNearDistance: number;
	shelterFarDistance: number;
	shelterMargin: number;
	chunks: readonly ForestChunk[];
	// Whether the native plants are drawn. When their atlas fails to load they are not, and hide nothing.
	plantsShown: boolean;
	// Everywhere along the trail that the visitor could stop or glide to and look from.
	eyes: readonly Eye[];
	// During travel, spots that appear well away from the trail on screen are preferred when there are any.
	preferClearOf: ScreenTrack | null;
}

export type PlacementRule = (anchor: DiscoveryAnchor, context: PlacementContext) => boolean;

function horizontalDistance(a: Vec3 | DiscoveryAnchor, b: Vec3): number {
	return Math.hypot(a.x - b.x, a.z - b.z);
}

function depthBandFor(distance: number, context: PlacementContext): DepthBand {
	if (distance < context.foregroundDistance)
		return DepthBand.Foreground;
	if (distance < context.backgroundDistance)
		return DepthBand.Midground;
	return DepthBand.Background;
}

export function onAnchorKinds(kinds: readonly AnchorKind[]): PlacementRule {
	return (anchor) => kinds.includes(anchor.kind);
}

export function inDepthBands(bands: readonly DepthBand[]): PlacementRule {
	return (anchor, context) => bands.includes(depthBandFor(horizontalDistance(anchor, context.camera), context));
}

function inTree(anchor: DiscoveryAnchor): boolean {
	return anchor.kind === AnchorKind.TrunkHigh || anchor.kind === AnchorKind.Branch || anchor.kind === AnchorKind.Web;
}

// Inside the central part of the field of view, horizontally and vertically, so a discovery never sits near the edge
// of the screen where reaching for it would mean steering away from the trail. Looking up into a tree is natural, so
// tree animals may sit higher on screen than anything on the ground.
export const inView: PlacementRule = (anchor, context) => {
	const dx = anchor.x - context.camera.x;
	const dz = anchor.z - context.camera.z;
	const length = Math.hypot(dx, dz);
	const forwardLength = Math.hypot(context.forward.x, context.forward.z);
	if (length === 0 || forwardLength === 0)
		return false;

	const cosine = (dx * context.forward.x + dz * context.forward.z) / (length * forwardLength);
	const elevation = Math.atan2(anchor.y + bodyCentre * context.scale - context.camera.y, length);
	const verticalMargin = elevation > 0 && inTree(anchor) ? context.viewMarginAbove : context.viewMargin;
	return cosine > Math.cos(context.halfFov * context.viewMargin) && Math.abs(elevation) < context.halfFovVertical * verticalMargin;
};

export const withinCueBand: PlacementRule = (anchor, context) => {
	const band = context.cueBand;
	const distance = distanceToBody(anchor, context.scale, band.spark);
	return distance >= band.nearest && distance <= band.farthest;
};

const torchSample = lightSample();
// The settled torch is predicted from where the spark should come to rest, so a spot must be lit with room to spare.
const settledMargin = 1.25;

// A pause discovery is dark now, so its eyes glint rather than fade; not revealed before the species' minimum pause;
// and revealed once the beam has widened, which beside the moving beam only stopping brings.
export const withinTorchBand: PlacementRule = (anchor, context) => {
	const { torchBand: band, scale, body } = context;
	const { x, y, z } = anchor;
	if (startlesEyes(torchOnBody(band.now, x, y, z, scale, body, torchSample), band.lit))
		return false;
	if (band.before && torchOnBody(band.before, x, y, z, scale, body, torchSample) >= band.lit)
		return false;
	return torchOnWholeBody(band.settled, x, y, z, scale, body, torchSample) >= band.found * settledMargin;
};

// The gramophone waits beside the trail, where it is easy to stop for, rather than out among the trees.
export const withinMusicReach: PlacementRule = (anchor, context) => anchor.fromTrail <= context.musicTrailReach;

// A web is never turned to the visitor, so one is chosen only if they will come to rest on the side it faces, close
// enough to make out its spider and far enough to see the whole web. The spider is too small to show around a trunk or
// a stub, so neither may stand between them.
export const webInSight: PlacementRule = (anchor, context) => {
	const { web } = anchor;
	const { restingView: view } = context;
	const dx = view.x - anchor.x;
	const dz = view.z - anchor.z;
	const distance = Math.hypot(dx, dz);
	const towards = dx * Math.cos(anchor.facing) - dz * Math.sin(anchor.facing);
	return web !== undefined
		&& distance >= context.webNearDistance
		&& distance <= context.webFarDistance
		&& towards >= distance * context.webFacing
		&& webInClearView(context.chunks, view, web, context.footprint);
};

// A shelter's scenes play on and above its bench, so the visitor must rest in front of its opening, near enough to make
// them out, and see the bench past every trunk and stub.
const shelterSightRadius = 0.25;
const aboveBench = 0.45;
const bench = vec3();

export const shelterInSight: PlacementRule = (anchor, context) => seesIntoShelter(anchor, context.restingView, context);

function seesIntoShelter(anchor: DiscoveryAnchor, view: Vec3, context: PlacementContext): boolean {
	const dx = view.x - anchor.x;
	const dz = view.z - anchor.z;
	const distance = Math.hypot(dx, dz);
	const towards = dx * Math.cos(anchor.facing) - dz * Math.sin(anchor.facing);
	if (distance < context.shelterNearDistance || distance > context.shelterFarDistance || towards < distance * context.shelterFacing)
		return false;

	setVec3(bench, anchor.x, anchor.y + benchHeight + aboveBench, anchor.z);
	return inClearView(context.chunks, view, bench, shelterSightRadius);
}

// Where on the trail ahead the visitor would best stop to look into a shelter they are riding up to: the spot nearest the
// middle of its range of distances from which they can see in, before they reach it. Null if there is none.
export function shelterViewpoint(anchor: DiscoveryAnchor, context: PlacementContext): Eye | null {
	const ideal = (context.shelterNearDistance + context.shelterFarDistance) / 2;
	let best: Eye | null = null;
	let nearest = Infinity;
	for (const eye of context.eyes) {
		const approaching = (anchor.x - eye.x) * eye.forwardX + (anchor.z - eye.z) * eye.forwardZ > 0;
		const offIdeal = Math.abs(horizontalDistance(anchor, eye) - ideal);
		if (approaching && offIdeal < nearest && seesIntoShelter(anchor, eye, context)) {
			best = eye;
			nearest = offIdeal;
		}
	}
	return best;
}

export const shelterInSightAhead: PlacementRule = (anchor, context) => shelterViewpoint(anchor, context) !== null;

const body = vec3();

// Room for the whole body, checked against every active chunk so a tree or rock just over a chunk boundary counts.
// On the ground the footprint is a circle around the anchor; up a tree it is a sphere resting on the anchor. A trunk
// anchor lies on the bark, so the body is moved out along the anchor's facing to where the species clings.
// A web is larger than its spider and fixed to the wood around it, so it is checked as it hangs.
export const hasRoom: PlacementRule = (anchor, context) => {
	const { web } = anchor;
	if (web)
		return webStandsClear(context.chunks, web);
	if (anchor.kind === AnchorKind.Roadside)
		return shelterStandsClear(context.chunks, anchor.x, anchor.y, anchor.z, context.shelterMargin);

	const radius = context.footprint;
	const out = anchor.kind === AnchorKind.TrunkHigh ? context.trunkClearance : 0;
	body.x = anchor.x + Math.cos(anchor.facing) * out;
	body.y = anchor.y + radius;
	body.z = anchor.z - Math.sin(anchor.facing) * out;
	for (const chunk of context.chunks) {
		if (inTree(anchor)) {
			if (!clearInTrees(chunk, body, radius, anchor))
				return false;
		} else if (!standsClear(chunk, body.x, body.z, radius, anchor.tree, Math.min(radius, context.perchClearance))
				|| !clearOfTrailFeatures(chunk, body.x, body.z, radius)) {
			return false;
		}
	}
	return true;
};

// How far below its spot a body is taken to reach, so its feet are never hidden, and the least it is taken to reach above
// it, for a species whose model has not been measured yet.
const bodyBelow = 0.05;
const bodyAbove = 0.5;

// Nothing may be placed where a native plant would hide any of it, from anywhere the visitor could stop or glide to.
export const notBehindPlants: PlacementRule = (anchor, context) => {
	const { chunks, eyes, footprint, largestScale, body: shape, plantsShown } = context;
	if (!plantsShown)
		return true;

	const out = anchor.kind === AnchorKind.TrunkHigh ? context.trunkClearance : 0;
	const target = webColumn(anchor) ?? {
		x: anchor.x + Math.cos(anchor.facing) * out,
		z: anchor.z - Math.sin(anchor.facing) * out,
		radius: footprint,
		low: anchor.y + Math.min(0, shape.bottom * largestScale) - bodyBelow,
		high: anchor.y + Math.max(shape.top, bodyAbove) * largestScale,
	};
	return clearOfPlants(chunks, target, anchor, eyes);
};

export const campfireNotBehindPlants: PlacementRule = (anchor, { chunks, eyes, largestScale, plantsShown }) =>
	!plantsShown || clearOfPlants(chunks, campfireColumn(anchor, largestScale), anchor, eyes);

// The campfire burns a few metres from its tent, along the anchor's facing, so it needs clear ground of its own.
export const campfireHasRoom: PlacementRule = (anchor, context) => {
	const reach = campfireDistance * context.largestScale;
	const radius = campfireRadius * context.largestScale;
	const x = anchor.x + Math.cos(anchor.facing) * reach;
	const z = anchor.z - Math.sin(anchor.facing) * reach;
	for (const chunk of context.chunks) {
		if (!standsClear(chunk, x, z, radius, undefined, Math.min(radius, context.perchClearance))
				|| !clearOfTrailFeatures(chunk, x, z, radius))
			return false;
	}
	return true;
};

// Not beyond the distance at which fog and intervening trunks swallow even a self-lit discovery.
export const withinSight: PlacementRule = (anchor, context) =>
	horizontalDistance(anchor, context.camera) <= context.backgroundDistance * context.sightReach;

function passes(anchor: DiscoveryAnchor, rules: readonly PlacementRule[], context: PlacementContext): boolean {
	for (const rule of rules) {
		if (!rule(anchor, context))
			return false;
	}
	return true;
}

// A cue that appears well away from the trail on screen stops travel as soon as the visitor points at it. Cues closer
// to the trail are still allowed, and the near-track attention rule covers them.
function clearOfTrack(anchor: DiscoveryAnchor, view: ScreenTrack, scale: number): boolean {
	return view.guide.clearOfTrack(anchor.x, anchor.y + bodyCentre * scale, anchor.z, view.viewport, view.travel);
}

// Picks a random anchor that passes every rule, from those the context prefers when there are any. Preferred
// candidates are swapped to the front of the list as they are found, so no second list is needed. The candidate list
// can be passed in and reused, because placement also runs during travel.
export function findPlacement(
	anchors: readonly DiscoveryAnchor[],
	rules: readonly PlacementRule[],
	context: PlacementContext,
	random: SeededRandom,
	candidates: DiscoveryAnchor[] = [],
): DiscoveryAnchor | null {
	candidates.length = 0;
	const view = context.preferClearOf;
	let preferred = 0;
	for (const anchor of anchors) {
		if (!passes(anchor, rules, context))
			continue;

		candidates.push(anchor);
		if (view && clearOfTrack(anchor, view, context.scale)) {
			const last = candidates.length - 1;
			const first = candidates[preferred];
			if (first) {
				candidates[preferred] = anchor;
				candidates[last] = first;
			}
			preferred++;
		}
	}
	if (candidates.length === 0)
		return null;

	const choices = preferred > 0 ? preferred : candidates.length;
	const anchor = candidates[Math.min(choices - 1, Math.floor(random.next() * choices))] ?? null;
	candidates.length = 0;
	return anchor;
}
