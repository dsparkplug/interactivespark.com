import { shelterHeight, shelterRadius, shelterSink } from "../discoveries/shelterLayout";
import { campfireDistance, campfireRadius } from "../discoveries/tentLayout";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import type { PlantColumn } from "../types/Plants";
import { clearOfTrailFeatures, roomAround, standsClear } from "./clearance";
import type { GroundSurface } from "./GroundSurface";
import type { KeepClearGrid, SwathEnd } from "./KeepClearGrid";
import type { TrailSample } from "./TrailCurve";

// The space that the largest discovery at a kind of spot can fill, in metres: a radius that holds it however it is
// turned, and how far it reaches below and above the spot.
export interface SpotRoom {
	radius: number;
	below: number;
	above: number;
}

// These are fixed, rather than read from the settings, so that changing a discovery's size does not move any plant. A
// test checks that every discovery fits.
export const spotRooms: Record<Exclude<AnchorKind, AnchorKind.Web>, SpotRoom> = {
	[AnchorKind.Ground]: { radius: 1, below: 0.1, above: 2.1 },
	[AnchorKind.TreeBase]: { radius: 1.53, below: 0.1, above: 2.1 },
	[AnchorKind.Clearing]: { radius: 1.6, below: 0.1, above: 2.1 },
	[AnchorKind.TrunkHigh]: { radius: 0.45, below: 0.4, above: 0.9 },
	[AnchorKind.Branch]: { radius: 0.34, below: 0.35, above: 0.75 },
	[AnchorKind.Roadside]: { radius: shelterRadius, below: shelterSink, above: shelterHeight },
};
// How far past its threads a web needs room, for its movement and its spider's.
const webMargin = 0.15;
const campfireHeight = 1.2;

// Where the visitor's eyes can be. Steering and parallax move them this far to either side of the trail, and parallax,
// sway and the suspension move them up and down about the camera's height.
export const eyeHeight = 1.15;
export const eyeReach = 0.7;
const eyeRise = 0.3;
// The trail bends a little within a stretch, and is not quite the way the view faces.
const eyeMargin = 0.05;
// Each eye stands for the trail halfway to the next. The views of a spot from this many neighbouring eyes that can all
// see it are checked as one, as wide as the stretch of trail they stand for.
export const eyeSpacing = 0.6;
const eyesPerView = 4;
// The view looks along the trail towards a point this far ahead.
const lookAhead = 6.5;
// A discovery is chosen well inside the view. Pointing at it then carries the visitor closer, as far as the nearest
// distance a glide ends at, while the view turns to keep it on screen.
const chosenAngle = 0.62;
const turnedAngle = 1.35;
const chosenCosine = Math.cos(chosenAngle);
const turnedCosine = Math.cos(turnedAngle);
const glideNearest = 5.8;
const nearestView = 2.5;
// The furthest a discovery can be lit from, and the furthest the tent, which lights itself, can be seen from.
const furthestView = 18;
export const furthestTent = 29;
const furthestWeb = 12;

export interface Eye {
	x: number;
	y: number;
	z: number;
	// The way the view faces, as a unit vector on the ground.
	forwardX: number;
	forwardZ: number;
}

const here: TrailSample = { x: 0, z: 0, heading: 0 };
const ahead: TrailSample = { x: 0, z: 0, heading: 0 };

// Fills a list with the eyes along a stretch of the trail, reusing the ones already in it.
export function eyesAlong(ground: GroundSurface, from: number, to: number, out: Eye[] = [], spacing = eyeSpacing): Eye[] {
	let count = 0;
	for (let along = Math.max(0, from); along <= to; along += spacing) {
		ground.trail.sample(along, here);
		ground.trail.sample(along + lookAhead, ahead);
		const dx = ahead.x - here.x;
		const dz = ahead.z - here.z;
		const length = Math.sqrt(dx * dx + dz * dz) || 1;
		const eye = out[count] ?? { x: 0, y: 0, z: 0, forwardX: 0, forwardZ: 0 };
		eye.x = here.x;
		eye.y = ground.heightAtTrail(along, 0) + eyeHeight;
		eye.z = here.z;
		eye.forwardX = dx / length;
		eye.forwardZ = dz / length;
		out[count] = eye;
		count++;
	}
	out.length = count;
	return out;
}

function furthestFor(kind: AnchorKind): number {
	if (kind === AnchorKind.Clearing)
		return furthestTent;
	return kind === AnchorKind.Web ? furthestWeb : furthestView;
}

// Whether a visitor whose eyes are there could be looking at a discovery at the spot.
export function canSee(eye: Readonly<Eye>, spot: Readonly<Pick<DiscoveryAnchor, "kind" | "x" | "z">>): boolean {
	const dx = spot.x - eye.x;
	const dz = spot.z - eye.z;
	const distance = Math.sqrt(dx * dx + dz * dz);
	if (distance < nearestView || distance > furthestFor(spot.kind))
		return false;
	return dx * eye.forwardX + dz * eye.forwardZ >= (distance >= glideNearest ? turnedCosine : chosenCosine) * distance;
}

export function webColumn({ x, z, web }: Readonly<DiscoveryAnchor>): PlantColumn | null {
	if (!web)
		return null;

	const radius = Math.max(...web.ends.map((end) => Math.hypot(end.x - x, end.z - z)));
	const low = Math.min(...web.ends.map((end) => end.y));
	const high = Math.max(...web.ends.map((end) => end.y));
	return { x, z, radius: radius + webMargin, low: low - webMargin, high: high + webMargin };
}

export function campfireColumn({ x, y, z, facing }: Readonly<DiscoveryAnchor>, scale = 1): PlantColumn {
	return {
		x: x + Math.cos(facing) * campfireDistance * scale,
		z: z - Math.sin(facing) * campfireDistance * scale,
		radius: campfireRadius * scale,
		low: y,
		high: y + campfireHeight * scale,
	};
}

// The columns a discovery at a spot in a chunk can fill. On the ground a discovery is placed only where its whole
// footprint keeps clear of wood, rocks and the trail, so one can be no wider than the room there is.
export function spotColumns(anchor: Readonly<DiscoveryAnchor>, chunk: ForestChunk): PlantColumn[] {
	const { x, y, z, kind } = anchor;
	if (kind === AnchorKind.Web) {
		const web = webColumn(anchor);
		return web ? [web] : [];
	}

	const room = spotRooms[kind];
	const inTree = kind === AnchorKind.TrunkHigh || kind === AnchorKind.Branch;
	const radius = inTree ? room.radius : roomAround(chunk, x, z, room.radius, anchor.tree);
	const body: PlantColumn = { x, z, radius, low: y - room.below, high: y + room.above };
	return kind === AnchorKind.Clearing ? [body, campfireColumn(anchor)] : [body];
}

function swathEnd({ x, z, radius, low, high }: Readonly<PlantColumn>): SwathEnd {
	return { x, z, halfWidth: radius, low, high };
}

// Marks what plants must keep out of for one spot: the discovery itself, and the ground between a tent and its campfire.
export function keepSpotClear(grid: KeepClearGrid, anchor: Readonly<DiscoveryAnchor>, chunk: ForestChunk): void {
	const [body, campfire] = spotColumns(anchor, chunk);
	if (!body)
		return;

	grid.markColumn(body);
	if (campfire) {
		grid.markColumn(campfire);
		grid.markSwath(swathEnd(body), swathEnd(campfire));
	}
}

// Whether a clearing has room for a tent and its campfire, by the rules that place one. Stubs are left out, so this never
// rules out a clearing that could hold one.
export function couldHoldTent(anchor: Readonly<DiscoveryAnchor>, chunks: readonly ForestChunk[]): boolean {
	if (anchor.kind !== AnchorKind.Clearing)
		return false;

	const tent = { x: anchor.x, z: anchor.z, radius: spotRooms[AnchorKind.Clearing].radius };
	return [tent, campfireColumn(anchor)].every(({ x, z, radius }) => chunks.every((chunk) =>
		standsClear(chunk, x, z, radius, undefined, Number.NEGATIVE_INFINITY) && clearOfTrailFeatures(chunk, x, z, radius)));
}

// Marks every view of a tent and its campfire. They glow, so they are seen from much further off than anything else, and
// few would ever be placed if every plant in between ruled one out. Placing a tent counts a plant anywhere within the
// width of the eyes' end as in the way, so that end is marked all round, as well as the swath from it.
export function keepTentInView(grid: KeepClearGrid, anchor: Readonly<DiscoveryAnchor>, chunk: ForestChunk, eyes: readonly Eye[]): void {
	for (const target of spotColumns(anchor, chunk)) {
		for (const { from, to } of viewsOf(target, anchor, eyes)) {
			grid.markSwath(from, to);
			grid.markColumn({ x: from.x, z: from.z, radius: from.halfWidth, low: from.low, high: from.high });
		}
	}
}

// A view of something: from everywhere the eyes can be along a stretch of the trail, to all of it.
export interface View {
	from: SwathEnd;
	to: SwathEnd;
}

// Everywhere the eyes can be between two eyes, as wide as it looks from a target: their reach to either side of the
// trail and their stretch along it.
function eyesEnd(first: Readonly<Eye>, last: Readonly<Eye>, target: Readonly<PlantColumn>): SwathEnd {
	const x = (first.x + last.x) / 2;
	const z = (first.z + last.z) / 2;
	const dx = target.x - x;
	const dz = target.z - z;
	const length = Math.sqrt(dx * dx + dz * dz) || 1;
	const along = Math.abs(dx * first.forwardX + dz * first.forwardZ) / length;
	const across = Math.abs(dx * first.forwardZ - dz * first.forwardX) / length;
	const halfStretch = (Math.hypot(last.x - first.x, last.z - first.z) + eyeSpacing) / 2;
	const halfWidth = eyeReach * along + halfStretch * across + eyeMargin;
	return { x, z, halfWidth, low: Math.min(first.y, last.y) - eyeRise, high: Math.max(first.y, last.y) + eyeRise };
}

// Every view of a target at a spot from the eyes that could be looking at it.
export function viewsOf(
	target: Readonly<PlantColumn>,
	spot: Readonly<Pick<DiscoveryAnchor, "kind" | "x" | "z">>,
	eyes: readonly Eye[],
): View[] {
	const views: View[] = [];
	const to = swathEnd(target);
	let first: Eye | undefined;
	let last: Eye | undefined;
	let count = 0;
	const finish = (): void => {
		if (first && last)
			views.push({ from: eyesEnd(first, last, target), to });
		first = undefined;
		count = 0;
	};
	for (const eye of eyes) {
		if (!canSee(eye, spot)) {
			finish();
			continue;
		}

		first ??= eye;
		last = eye;
		count++;
		if (count === eyesPerView)
			finish();
	}
	finish();
	return views;
}
