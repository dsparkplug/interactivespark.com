import { clamp } from "../shared/math";
import {
	addScaledVec3,
	copyVec3,
	crossVec3,
	distanceVec3,
	normaliseVec3,
	setVec3,
	subtractVec3,
	type Vec3,
	vec3,
} from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import type { RockInstance, StumpInstance } from "../types/ForestChunk";
import { PlantSpecies } from "../types/Plants";
import {
	add,
	countFor,
	groundSearch,
	habits,
	longestReach,
	type Obstacle,
	pause,
	type PlantBed,
	standsApart,
	within,
} from "./plantBed";
import { fits } from "./plantClearance";
import { addSpray, addStem, type GrownPlant, seedling } from "./plantForms";
import { fungusRoom } from "./plantGrid";
import { createRockShape, rockFormCount, type RockShape, rockSurface } from "./rockForms";
import type { SeededRandom } from "./seededRandom";
import { stumpCutHeight, stumpRadius, stumpReach } from "./stumpForm";
import { windingReach } from "./TrailCurve";
import { yawAlong } from "./yawAlong";

// A surface that a coral pea climbs. It gives the point a share of the way up one side and on over the top, where 0 is
// low on the near side and 1 is the far end of the climb.
export interface Support {
	x: number;
	z: number;
	// Which way the plant grows from, as an angle in the world from +X towards +Z.
	angle: number;
	pointAt: (share: number, out: Vec3) => Vec3;
}

// The stem lies this far off the surface, so its straight lengths do not cut into the curve between their ends.
const stemLift = 0.012;
const stemRadius = 0.006;
const stemStep = 0.12;
const climbSamples = 40;
const shortestStem = 0.9;
const shortestClimb = 0.12;
const sprayCount = 7;
const sprayRoll = 0.4;
const rootDistanceMin = 0.25;
const rootDistanceMax = 0.5;
// A rock is climbed from below its middle, over the top and down its far side.
const rockClimbFrom = -0.12;
const rockClimbTo = Math.PI - rockClimbFrom;
// The stem rounds a stump's rim from this far below its cut to this far across it, so it does not cut the corner.
const rimRound = 0.06;
// How far across the cut of a stump the stem goes, from its near edge.
const stumpCross = 1.3;
const smallestClimbedRock = 0.3;
const climbAngles = 12;

export function coralPeaPieces(longest: number): { sprays: number; stems: number } {
	return { sprays: sprayCount, stems: Math.ceil(longest / stemStep) + 2 };
}

export function rockSupport(rock: Readonly<RockInstance>, shape: RockShape, angle: number): Support {
	return {
		x: rock.x,
		z: rock.z,
		angle,
		pointAt: (share, out) => rockSurface(rock, shape, angle, rockClimbFrom + (rockClimbTo - rockClimbFrom) * share, out),
	};
}

export function stumpSupport(stump: Readonly<StumpInstance>, angle: number): Support {
	const edge = stumpRadius(stump, stump.height, angle);
	const side = stumpCutHeight(stump, angle, 1);
	const total = side + edge * stumpCross;
	return {
		x: stump.x,
		z: stump.z,
		angle,
		pointAt: (share, out) => {
			const along = share * total;
			// Bulging out past the rim by the most at the rim itself.
			const rim = Math.max(0, 1 - Math.abs(along - side) / rimRound) * rimRound * 0.5;
			if (along <= side) {
				const radius = stumpRadius(stump, along, angle) + rim;
				return setVec3(out, stump.x + Math.cos(angle) * radius, stump.y + along + rim, stump.z + Math.sin(angle) * radius);
			}

			// On the cut, a distance past the middle counts as out on the far side.
			const fromMiddle = edge - (along - side) + rim;
			const facing = fromMiddle >= 0 ? angle : angle + Math.PI;
			const far = Math.abs(fromMiddle);
			const height = stumpCutHeight(stump, facing, far / stumpRadius(stump, stump.height, facing));
			return setVec3(out, stump.x + Math.cos(facing) * far, stump.y + height + rim, stump.z + Math.sin(facing) * far);
		},
	};
}

const step = vec3();
const tangent = vec3();
const outward = vec3();
const side = vec3();

// Points along the climb, from where it leaves the ground to where it meets it again, each lifted off the surface.
function climb(support: Support, groundAt: (x: number, z: number) => number): Vec3[] {
	const surface = Array.from({ length: climbSamples + 1 }, (_, i) => support.pointAt(i / climbSamples, vec3()));
	const showing = surface.map((point) => point.y >= groundAt(point.x, point.z));
	const start = showing.indexOf(true);
	if (start < 0)
		return [];

	const end = showing.indexOf(false, start);

	// Every point of the climb is in one upright plane, so square to the stem within it is straight off the surface.
	const across = vec3(-Math.sin(support.angle), 0, Math.cos(support.angle));
	return surface.slice(start, end < 0 ? undefined : end).map((point, i, points) => {
		subtractVec3(tangent, points[Math.min(points.length - 1, i + 1)] ?? point, points[Math.max(0, i - 1)] ?? point);
		normaliseVec3(crossVec3(outward, tangent, across));
		return addScaledVec3(copyVec3(vec3(), point), outward, stemLift);
	});
}

// Evenly spaced points along a path, up to a length. The path's own points are close together, so cutting the corners
// between them does not show.
function evenly(path: readonly Vec3[], spacing: number, length: number): Vec3[] {
	const [first] = path;
	if (!first)
		return [];

	const points = [first];
	let last = first;
	for (const point of path) {
		if (points.length * spacing > length)
			break;
		if (distanceVec3(last, point) < spacing)
			continue;

		points.push(point);
		last = point;
	}
	return points;
}

// The roll that turns the face of a spray as far as it can towards a direction.
export function rollTowards(yaw: number, pitch: number, { x, y, z }: Readonly<Vec3>): number {
	const up = -Math.sin(pitch) * Math.cos(yaw) * x + Math.cos(pitch) * y + Math.sin(pitch) * Math.sin(yaw) * z;
	const aside = Math.sin(yaw) * x + Math.cos(yaw) * z;
	return Math.atan2(aside, up);
}

// A coral pea rooted in the ground beside its support. Its stem lies along the ground, climbs over the support's
// surface and carries on along the ground if it comes down the far side. It has short sprays that lean off it. Nothing
// sways, because the stem lies on something that never moves. Returns null when there is too little to climb.
export function growCoralPea(
	random: SeededRandom,
	support: Support,
	groundAt: (x: number, z: number) => number,
	length: number,
	wind: number,
): GrownPlant | null {
	const climbing = climb(support, groundAt);
	const [foot] = climbing;
	const top = climbing.reduce((highest, point) => Math.max(highest, point.y), -Infinity);
	if (!foot || top - foot.y < shortestClimb)
		return null;

	const rootDistance = random.range(rootDistanceMin, rootDistanceMax);
	const groundSteps = Math.ceil(rootDistance / stemStep);
	const onGround = (from: Readonly<Vec3>, away: number): Vec3 => {
		const x = from.x + Math.cos(support.angle) * away;
		const z = from.z + Math.sin(support.angle) * away;
		return vec3(x, groundAt(x, z) + stemLift, z);
	};
	const points = Array.from({ length: groundSteps }, (_, i) => onGround(foot, rootDistance * (1 - i / groundSteps)));
	points.push(...evenly(climbing, stemStep, length - rootDistance));
	const last = points[points.length - 1] ?? foot;
	if (last.y - groundAt(last.x, last.z) < stemStep) {
		for (let beyond = 1; points.length * stemStep < length; beyond++)
			points.push(onGround(last, -beyond * stemStep));
	}
	const stemLength = (points.length - 1) * stemStep;
	if (stemLength < shortestStem)
		return null;

	const plant = seedling();
	const still = { phase: 0, distance: 0 };
	addStem(plant, random, points, stemRadius, still.phase, () => 0, 1);
	setVec3(side, -Math.sin(support.angle), 0, Math.cos(support.angle));
	for (let i = 0; i < sprayCount; i++) {
		const index = clamp(Math.round(((i + 0.6) / sprayCount) * (points.length - 1)), 1, points.length - 1);
		const at = points[index];
		const before = points[index - 1];
		if (!at || !before)
			continue;

		normaliseVec3(subtractVec3(tangent, at, before));
		normaliseVec3(crossVec3(outward, tangent, side));
		const lean = (i % 2 === 0 ? 1 : -1) * random.range(0.3, 0.9);
		copyVec3(step, tangent);
		addScaledVec3(addScaledVec3(step, outward, random.range(0.2, 0.4)), side, lean);
		normaliseVec3(step);
		const yaw = yawAlong(step.x, step.z);
		const pitch = Math.asin(clamp(step.y, -1, 1));
		addSpray(plant, {
			image: PlantImage.CoralPea,
			x: at.x,
			y: at.y,
			z: at.z,
			yaw,
			pitch,
			roll: rollTowards(yaw, pitch, outward) + random.range(-sprayRoll, sprayRoll),
			size: length * random.range(0.16, 0.22),
			tint: random.next(),
			wind,
			sway: still,
		});
	}
	return plant;
}

interface Climbable {
	thing: Obstacle;
	reach: number;
	// Roughly the height of its top.
	top: number;
	support: (angle: number) => Support;
}

// Rocks and stumps big enough to climb and far enough from the trail, apart from a stump with ghost fungus on it.
function climbables(bed: PlantBed): Climbable[] {
	const { worldSeed, chunk, ground, settings } = bed;
	const { distanceMin, distanceMax } = settings.coralPea;
	const shapes = Array.from({ length: rockFormCount }, (_, form) => createRockShape(worldSeed, form));
	const rocks = chunk.rocks.flatMap((rock): Climbable[] => {
		const shape = shapes[rock.form];
		if (!shape || rock.size < smallestClimbedRock)
			return [];

		const top = rock.y + rock.size * rock.squash;
		return [{ thing: rock, reach: rock.size, top, support: (angle) => rockSupport(rock, shape, angle) }];
	});
	const stumps = chunk.stumps
		.filter((stump) => chunk.fungi.every(({ x, z }) => Math.hypot(x - stump.x, z - stump.z) > stumpReach(stump) + fungusRoom))
		.map((stump): Climbable => ({
			thing: stump,
			reach: stumpReach(stump),
			top: stump.y + stump.height,
			support: (angle) => stumpSupport(stump, angle),
		}));
	return [...rocks, ...stumps].filter(({ thing, reach }) => {
		const fromTrail = ground.trail.distanceTo(thing.x, thing.z, chunk.start - windingReach, chunk.end + windingReach);
		return fromTrail >= distanceMin + reach && fromTrail <= distanceMax;
	});
}

// Every coral pea crosses near the top of what it climbs, so one with a discovery's room there is not worth trying.
function isTopClear({ grid }: PlantBed, { thing, top }: Climbable): boolean {
	return grid.isClear({ x: thing.x, z: thing.z, radius: 0, low: top, high: top });
}

// Places a chunk's coral peas, each over a rock or stump chosen at random, trying a few ways round it. Everything tried
// on one rock or stump draws from a stream of its own, so whether a coral pea fits there changes none of the others.
export function* placeCoralPeas(bed: PlantBed): Generator<void, void> {
	const { random, ground, chunk, settings, location } = bed;
	const { perChunk, heightMin, heightMax, wind } = settings.coralPea;
	let left = countFor(random, perChunk, settings.countSpread);
	if (left === 0)
		return;

	const middle = (chunk.start + chunk.end) / 2;
	const search = (chunk.end - chunk.start) / 2 + groundSearch;
	const groundAt = (x: number, z: number): number => ground.groundHeightAt(x, z, middle - search, middle + search, location);
	const spread = habits[PlantSpecies.CoralPea].spread * heightMax;
	const tryClimb = (own: SeededRandom, choice: Climbable, angle: number, length: number): boolean => {
		const plant = growCoralPea(own, choice.support(angle), groundAt, length, wind);
		const [root] = plant?.stems ?? [];
		if (!plant || !root)
			return false;

		ground.trail.locate(root.x, root.z, middle - search, middle + search, location);
		const { along } = location;
		if (!standsApart(bed, root.x, root.z, spread) || !fits(bed, PlantSpecies.CoralPea, plant, root.y, along, choice.thing))
			return false;

		add(bed, PlantSpecies.CoralPea, root, length, spread, plant);
		return true;
	};
	const choices = climbables(bed);
	while (choices.length > 0 && left > 0) {
		const [choice] = choices.splice(random.int(0, choices.length - 1), 1);
		const own = random.fork(`${random.nextSeed()}`);
		if (!choice || !isTopClear(bed, choice))
			continue;

		bed.near = within([bed.around], choice.thing.x, choice.thing.z, longestReach, settings.hidingReach);
		// A shorter one is tried where the first does not fit.
		const firstAngle = own.range(0, Math.PI * 2);
		for (let turn = 0; turn < climbAngles; turn++) {
			const angle = firstAngle + (turn / climbAngles) * Math.PI * 2;
			if (tryClimb(own, choice, angle, own.range(heightMin, heightMax)) || tryClimb(own, choice, angle, heightMin)) {
				left--;
				break;
			}
			yield* pause(bed);
		}
	}
}
