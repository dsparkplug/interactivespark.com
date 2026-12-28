import type { DiscoverySettings } from "../config/schema";
import type { RoutePoint } from "../types/ShelterScene";
import { shelterRadius } from "./shelterLayout";

type AirmanSettings = DiscoverySettings["airman"];

// A point on the trail's centreline and the way the trail runs on from it, as a unit vector on the ground.
export interface TrailPoint {
	x: number;
	z: number;
	forwardX: number;
	forwardZ: number;
}

export interface RouteShelter {
	x: number;
	z: number;
	// The turn that points the opening along the shelter's own +X.
	facing: number;
}

// Whether a figure can run across the ground at a point.
export type ClearGround = (x: number, z: number) => boolean;

// A point part way along a route, and the way the route runs there.
export interface RoutePosition {
	x: number;
	z: number;
	headingX: number;
	headingZ: number;
}

// How much clear ground the running figure needs round it.
export const runnerClearance = 0.4;
// The figure comes out of the dark beside the shelter and dives in through one of its side windows: it appears this far
// out from the shelter's middle, leaps from this far out, and lands this far past the middle inside. Then it runs out
// of the opening, clearing the wall by this much.
export const approachFrom = shelterRadius + 4;
export const diveFrom = shelterRadius + 1.3;
export const diveTo = 0.3;
const outside = shelterRadius + 0.6;
// The crossing may move this far beyond crossAhead to meet the shelter more squarely.
const crossSearch = 10;
// The run beyond the trail leaves the crossing square to the trail, or turned this far, in radians, the way the trail
// runs on. A slight turn away from the visitor comes first, so it reads as fleeing rather than crossing a road.
const turns = [0.35, 0.15, 0.6, 0, 0.85];
// How far along the run's first stretch counts as the trail itself, which nothing stands on.
const trailClear = 0.8;
const sampleStep = 0.5;
// With no clear way into the trees, the figure runs along the far edge of the trail, this far from its centre.
const edgeOffset = 1.2;
const edgeShare = 0.6;

function point(x: number, z: number): RoutePoint {
	return { x, z };
}

function stretchClear(fromX: number, fromZ: number, toX: number, toZ: number, clear: ClearGround): boolean {
	const length = Math.hypot(toX - fromX, toZ - fromZ);
	const steps = Math.max(1, Math.ceil(length / sampleStep));
	for (let step = 0; step <= steps; step++) {
		const share = step / steps;
		if (!clear(fromX + (toX - fromX) * share, fromZ + (toZ - fromZ) * share))
			return false;
	}
	return true;
}

// The trail point the figure crosses at: at least crossAhead along the trail beyond the point nearest the spark, and
// within crossSearch of that, the one nearest the shelter.
function crossingIndex(
	trail: readonly TrailPoint[],
	sparkX: number,
	sparkZ: number,
	shelterX: number,
	shelterZ: number,
	crossAhead: number,
): number {
	let nearest = 0;
	for (let index = 1; index < trail.length; index++) {
		const candidate = trail[index];
		const best = trail[nearest];
		if (candidate && best && Math.hypot(candidate.x - sparkX, candidate.z - sparkZ) < Math.hypot(best.x - sparkX, best.z - sparkZ))
			nearest = index;
	}

	let along = 0;
	let chosen = -1;
	let chosenDistance = Number.POSITIVE_INFINITY;
	for (let index = nearest + 1; index < trail.length; index++) {
		const before = trail[index - 1];
		const here = trail[index];
		if (!before || !here)
			break;

		along += Math.hypot(here.x - before.x, here.z - before.z);
		if (along < crossAhead)
			continue;
		if (along > crossAhead + crossSearch)
			break;

		const distance = Math.hypot(here.x - shelterX, here.z - shelterZ);
		if (distance < chosenDistance) {
			chosen = index;
			chosenDistance = distance;
		}
	}
	return chosen;
}

// The way a figure runs through a shelter: in through the side window whose far side is further from the spark, out of
// the dark beyond the shelter rather than between the visitor and it, unless something stands where it would come
// from, out of the opening, across the trail at least crossAhead beyond the spark, so it passes in
// front of the visitor rather than over the spark, and on into the trees on the far side along a line clear of trunks,
// rocks and stumps. With no clear line, it turns along the trail's far edge instead. Null when the trail ahead is too
// short to cross far enough beyond the spark.
export function planAirmanRoute(
	shelter: Readonly<RouteShelter>,
	spark: Readonly<RoutePoint>,
	trail: readonly TrailPoint[],
	clear: ClearGround,
	settings: Readonly<AirmanSettings>,
): RoutePoint[] | null {
	const crossing = trail[crossingIndex(trail, spark.x, spark.z, shelter.x, shelter.z, settings.crossAhead)];
	if (!crossing)
		return null;

	// The windows face a quarter turn either side of the opening, along the shelter's own +Z and -Z.
	const windowX = Math.sin(shelter.facing);
	const windowZ = Math.cos(shelter.facing);
	const outFrom = (side: number, reach: number): RoutePoint =>
		point(shelter.x + windowX * side * reach, shelter.z + windowZ * side * reach);
	const fromSpark = (side: number): number =>
		Math.hypot(outFrom(side, approachFrom).x - spark.x, outFrom(side, approachFrom).z - spark.z);
	const further = fromSpark(1) >= fromSpark(-1) ? 1 : -1;
	const clearFrom = (side: number): boolean => stretchClear(
		outFrom(side, approachFrom).x,
		outFrom(side, approachFrom).z,
		outFrom(side, diveFrom).x,
		outFrom(side, diveFrom).z,
		clear,
	);
	const side = clearFrom(further) || !clearFrom(-further) ? further : -further;
	const openX = Math.cos(shelter.facing);
	const openZ = -Math.sin(shelter.facing);
	const entry = [outFrom(side, approachFrom), outFrom(side, diveFrom), outFrom(side, -diveTo)];
	const out = point(shelter.x + openX * outside, shelter.z + openZ * outside);

	const { forwardX, forwardZ } = crossing;
	const shelterSide = (out.x - crossing.x) * -forwardZ + (out.z - crossing.z) * forwardX;
	const awayX = shelterSide > 0 ? forwardZ : -forwardZ;
	const awayZ = shelterSide > 0 ? -forwardX : forwardX;
	for (const turn of turns) {
		const directionX = awayX * Math.cos(turn) + forwardX * Math.sin(turn);
		const directionZ = awayZ * Math.cos(turn) + forwardZ * Math.sin(turn);
		const endX = crossing.x + directionX * settings.runDistance;
		const endZ = crossing.z + directionZ * settings.runDistance;
		if (stretchClear(crossing.x + directionX * trailClear, crossing.z + directionZ * trailClear, endX, endZ, clear))
			return [...entry, out, point(crossing.x, crossing.z), point(endX, endZ)];
	}

	const edgeX = crossing.x + awayX * edgeOffset;
	const edgeZ = crossing.z + awayZ * edgeOffset;
	const along = settings.runDistance * edgeShare;
	return [...entry, out, point(edgeX, edgeZ), point(edgeX + forwardX * along, edgeZ + forwardZ * along)];
}

export function routeLength(route: readonly RoutePoint[]): number {
	let length = 0;
	for (let index = 1; index < route.length; index++) {
		const before = route[index - 1];
		const here = route[index];
		if (before && here)
			length += Math.hypot(here.x - before.x, here.z - before.z);
	}
	return length;
}

// Where a figure is once it has run `distance` along the route, held at the end once it gets there.
export function alongRoute(route: readonly RoutePoint[], distance: number, out: RoutePosition): RoutePosition {
	let left = Math.max(0, distance);
	for (let index = 1; index < route.length; index++) {
		const before = route[index - 1];
		const here = route[index];
		if (!before || !here)
			break;

		const length = Math.hypot(here.x - before.x, here.z - before.z);
		const last = index === route.length - 1;
		if (left <= length || last) {
			const share = length > 0 ? Math.min(1, left / length) : 0;
			out.x = before.x + (here.x - before.x) * share;
			out.z = before.z + (here.z - before.z) * share;
			out.headingX = length > 0 ? (here.x - before.x) / length : 1;
			out.headingZ = length > 0 ? (here.z - before.z) / length : 0;
			return out;
		}
		left -= length;
	}

	const only = route[0];
	out.x = only?.x ?? 0;
	out.z = only?.z ?? 0;
	out.headingX = 1;
	out.headingZ = 0;
	return out;
}

// How long the figure takes to burst out of the shelter: the flicker inside before the scene plays.
export function airmanStirTime(settings: Readonly<AirmanSettings>): number {
	return settings.flickerTime;
}

// How long a run of the given length lasts, until the last embers it shed have died.
export function airmanRunTime(length: number, settings: Readonly<AirmanSettings>): number {
	return length / settings.runSpeed + settings.emberLife;
}
