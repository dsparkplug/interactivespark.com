import type { DiscoverySettings } from "../config/schema";
import { clamp, degreesToRadians } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { setVec3, type Vec3, vec3 } from "../shared/vec3";
import { SceneStep, type ShelterScene } from "../types/ShelterScene";
import { benchGap, benchHeight, innerRadius } from "./shelterLayout";

type ShadowSettings = DiscoverySettings["shadow"];

// A capsule between two points, or a sphere where they meet.
export interface Capsule {
	a: Vec3;
	b: Vec3;
	radius: number;
}

// A flat disc lying level, such as a hat's brim.
export interface Disc {
	centre: Vec3;
	radius: number;
}

// The invisible passenger, as the shapes whose shadow the shelter's inside catches, in the shelter's own space.
export interface PassengerShape {
	capsules: readonly Capsule[];
	brim: Disc;
}

// Where each part of a seated passenger lies, in metres from the middle of their hips: forward, up and to the side.
type Offset = readonly [number, number, number];

interface PartSpec {
	a: Offset;
	b: Offset;
	radius: number;
}

const body: readonly PartSpec[] = [
	{ a: [0, 0.08, 0], b: [-0.02, 0.42, 0], radius: 0.14 },
	{ a: [-0.02, 0.48, 0.16], b: [-0.02, 0.48, -0.16], radius: 0.065 },
	{ a: [-0.02, 0.5, 0], b: [0, 0.62, 0], radius: 0.05 },
	{ a: [-0.02, 0.46, 0.19], b: [0.06, 0.2, 0.2], radius: 0.045 },
	{ a: [-0.02, 0.46, -0.19], b: [0.06, 0.2, -0.2], radius: 0.045 },
	{ a: [0.06, 0.2, 0.2], b: [0.3, 0.1, 0.14], radius: 0.04 },
	{ a: [0.06, 0.2, -0.2], b: [0.3, 0.1, -0.14], radius: 0.04 },
	{ a: [0.02, 0, 0.1], b: [0.44, 0.02, 0.11], radius: 0.075 },
	{ a: [0.02, 0, -0.1], b: [0.44, 0.02, -0.11], radius: 0.075 },
	{ a: [0.45, 0, 0.11], b: [0.5, -0.44, 0.12], radius: 0.055 },
	{ a: [0.45, 0, -0.11], b: [0.5, -0.44, -0.12], radius: 0.055 },
	{ a: [0.48, -0.46, 0.12], b: [0.62, -0.46, 0.13], radius: 0.04 },
	{ a: [0.48, -0.46, -0.12], b: [0.62, -0.46, -0.13], radius: 0.04 },
];
const head: Offset = [0.01, 0.7, 0];
const headRadius = 0.1;
// The nose stands out further than a real one, so the turn of the head reads in its shadow.
const noseReach = 0.11;
const noseDrop = 0.015;
const noseRadius = 0.032;
const crownRise = 0.075;
const crownRadius = 0.09;
const brimRise = 0.055;
const brimRadius = 0.17;
// The hips sit this far in front of the backrest, and this far above the seat.
const hipsForward = 0.16;
const hipsUp = 0.08;
const hipsRadius = innerRadius - benchGap - hipsForward;
// How far the passenger rises off the seat in the middle of each shuffle.
const shuffleHop = 0.03;

export function createPassengerShape(): PassengerShape {
	const capsule = (radius: number): Capsule => ({ a: vec3(), b: vec3(), radius });
	return {
		capsules: [
			...body.map(({ radius }) => capsule(radius)),
			capsule(headRadius),
			capsule(noseRadius),
			capsule(crownRadius),
		],
		brim: { centre: vec3(), radius: brimRadius },
	};
}

// Where the passenger sits, as an angle round the shelter, from metres along the bench from its middle.
function seatAngle(seat: number): number {
	return Math.PI + seat / hipsRadius;
}

const hips = vec3();
const forward = vec3();
const side = vec3();

function place(out: Vec3, [ahead, up, across]: Offset, lift: number): Vec3 {
	return setVec3(
		out,
		hips.x + forward.x * ahead + side.x * across,
		hips.y + up + lift,
		hips.z + forward.z * ahead + side.z * across,
	);
}

// Seats the passenger a distance along the bench, lifted off it by part of a shuffle, with their head turned by a yaw
// from straight ahead, in the same sense as a model's yaw.
export function posePassenger(shape: PassengerShape, seat: number, lift: number, headYaw: number): void {
	const angle = seatAngle(seat);
	setVec3(hips, Math.cos(angle) * hipsRadius, benchHeight + hipsUp, Math.sin(angle) * hipsRadius);
	setVec3(forward, -Math.cos(angle), 0, -Math.sin(angle));
	setVec3(side, -forward.z, 0, forward.x);
	const { capsules } = shape;
	for (let index = 0; index < body.length; index++) {
		const part = body[index];
		const capsule = capsules[index];
		if (!part || !capsule)
			continue;

		place(capsule.a, part.a, lift);
		place(capsule.b, part.b, lift);
	}
	const headCapsule = capsules[body.length];
	const nose = capsules[body.length + 1];
	const crown = capsules[body.length + 2];
	if (!headCapsule || !nose || !crown)
		return;

	const centre = place(headCapsule.a, head, lift);
	setVec3(headCapsule.b, centre.x, centre.y, centre.z);
	const lookX = forward.x * Math.cos(headYaw) + forward.z * Math.sin(headYaw);
	const lookZ = forward.z * Math.cos(headYaw) - forward.x * Math.sin(headYaw);
	setVec3(nose.a, centre.x + lookX * noseReach, centre.y - noseDrop, centre.z + lookZ * noseReach);
	setVec3(nose.b, nose.a.x, nose.a.y, nose.a.z);
	setVec3(crown.a, centre.x, centre.y + crownRise, centre.z);
	setVec3(crown.b, centre.x, centre.y + crownRise, centre.z);
	setVec3(shape.brim.centre, centre.x, centre.y + brimRise, centre.z);
}

// The yaw from straight ahead, for a passenger sitting a distance along the bench, that faces a point in the
// shelter's space.
export function bearingFromSeat(seat: number, point: Readonly<Vec3>): number {
	const angle = seatAngle(seat);
	const aheadX = -Math.cos(angle);
	const aheadZ = -Math.sin(angle);
	const dx = point.x - Math.cos(angle) * hipsRadius;
	const dz = point.z - Math.sin(angle) * hipsRadius;
	return Math.atan2(aheadZ * dx - aheadX * dz, aheadX * dx + aheadZ * dz);
}

// Until the scene plays, the passenger looks off to one side, down the trail for the bus, so the shadow shows a
// profile. Then the head turns towards the spark, as far as a neck turns.
export function headTarget(
	scene: Readonly<ShelterScene> | null,
	bearing: number,
	lookSide: number,
	settings: Readonly<ShadowSettings>,
): number {
	if (scene?.step !== SceneStep.Playing)
		return degreesToRadians(settings.lookAway) * lookSide;

	const limit = degreesToRadians(settings.turnLimit);
	return clamp(bearing, -limit, limit);
}

export interface Shuffle {
	// From 0 to 1, how much of the shuffle distance the passenger has moved.
	share: number;
	// How far, in metres, they are lifted off the seat.
	lift: number;
}

// The passenger shuffles along the bench in a few small steps, a while after the scene begins to play.
export function shuffleAt(scene: Readonly<ShelterScene> | null, settings: Readonly<ShadowSettings>, out: Shuffle): Shuffle {
	out.share = 0;
	out.lift = 0;
	if (scene?.step !== SceneStep.Playing)
		return out;

	const elapsed = scene.time - settings.shuffleAfter;
	const steps = Math.max(1, settings.shuffleSteps);
	if (elapsed <= 0)
		return out;

	const cycle = settings.shuffleStepTime + settings.shuffleRest;
	const step = Math.floor(elapsed / cycle);
	if (step >= steps || settings.shuffleStepTime <= 0) {
		out.share = 1;
		return out;
	}

	const within = Math.min(1, (elapsed - step * cycle) / settings.shuffleStepTime);
	out.share = (step + smoothstep(0, 1, within)) / steps;
	out.lift = Math.sin(Math.PI * within) * shuffleHop;
	return out;
}
