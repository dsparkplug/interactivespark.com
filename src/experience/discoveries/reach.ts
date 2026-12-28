import type { DiscoverySettings, ExperienceConfig } from "../config/schema";
import { smoothstep } from "../shared/smoothstep";
import { type Vec3, vec3 } from "../shared/vec3";
import { type LightSample, type LightShape, sampleLight, shadedGlow } from "../simulation/LightShape";
import type { BodyShape, DiscoveryType } from "../types/Discovery";
import { MovementState } from "../types/MovementState";

// Distances from the spark are measured in three dimensions, because a koala on a trunk is well above the spark, to a
// point half the scale above the anchor. It is not the middle of the measured body: it sits above a snake and below a
// hiker's middle, which moves the distance rules by only a few centimetres.
export const bodyCentre = 0.5;

// The radius that holds the whole body however it is turned.
export function bodyRadius(type: DiscoveryType, scale: number, settings: Readonly<DiscoverySettings>): number {
	return settings.types[type].footprint * scale;
}

export function distanceToBody(position: Vec3, scale: number, from: Vec3): number {
	return Math.hypot(position.x - from.x, position.y + bodyCentre * scale - from.y, position.z - from.z);
}

// How far from the spark a discovery's eyes still catch its light: the beam's reach while moving. It stays fixed on
// pausing, so a cue the visitor stops for keeps glinting while the beam shortens.
export function eyeshineDistance(light: Readonly<ExperienceConfig["light"]>): number {
	return light.beamRange[MovementState.Moving];
}

// Eyes fade out towards the eyeshine distance, given as reach, beyond which they no longer catch any of the light.
// Distance is to the point half the scale above the anchor (bodyCentre). The torch puts them out as it lights the
// body (see eyeshineUnderTorch).
export function eyeshineFor(distance: number, reach: number, settings: Readonly<DiscoverySettings>): number {
	return 1 - smoothstep(reach * settings.eyeshineFadeStart, reach, distance);
}

// A body measured at its middle alone, for a species whose model has not been measured yet.
export const pointBody: Readonly<BodyShape> = { bottom: bodyCentre, top: bodyCentre, side: 0 };

// The middle of a body, then high and low within it, then out to each side. The ends of its height stop short of the
// very top and bottom, where its outline is usually narrow.
const bodyOffsets: readonly (readonly [number, number, number])[] = [
	[0, 0, 0],
	[0, 1, 0],
	[0, -1, 0],
	[1, 0, 0],
	[-1, 0, 0],
	[0, 0, 1],
	[0, 0, -1],
];
const heightReach = 0.4;
const point = vec3();

function bodyPoint(
	offset: readonly [number, number, number],
	x: number,
	y: number,
	z: number,
	scale: number,
	body: Readonly<BodyShape>,
): Vec3 {
	point.x = x + offset[0] * body.side * scale;
	point.y = y + ((body.bottom + body.top) / 2 + offset[1] * (body.top - body.bottom) * heightReach) * scale;
	point.z = z + offset[2] * body.side * scale;
	return point;
}

// The torch as the discovery rules see it: its shape and the brightness of its glow and beam.
export interface TorchLight {
	readonly shape: Readonly<LightShape>;
	readonly glowIntensity: number;
	readonly beamIntensity: number;
}

// How brightly the torch must light a species to put its eyes out and to find it. A small, dark species needs more
// light than the rest before it can be made out.
export function findingBrightness(
	type: DiscoveryType,
	light: Readonly<ExperienceConfig["light"]>,
	settings: Readonly<DiscoverySettings>,
): number {
	return light.eyeshineBrightness * settings.types[type].findBrightness;
}

// Eyes start to fade at this fraction of the brightness that puts them out.
const eyeshineFadeFrom = 1 / 3;

// How brightly the torch lights a point, in the same units as its intensities: the sum materials/sparkLight.ts shades
// with, before a material's torch share, which only evens out how bright each texture looks.
export function torchBrightness(torch: Readonly<TorchLight>, x: number, y: number, z: number, sample: LightSample): number {
	sampleLight(torch.shape, x, y, z, sample);
	return shadedGlow(sample) * torch.glowIntensity + sample.beam * torch.beamIntensity;
}

// How brightly the torch lights the brightest part of a body standing at the given anchor. Eyes go out as soon as
// any part of the body is lit, wherever its eyes or its middle are.
export function torchOnBody(
	torch: Readonly<TorchLight>,
	x: number,
	y: number,
	z: number,
	scale: number,
	body: Readonly<BodyShape>,
	sample: LightSample,
): number {
	let brightest = 0;
	for (const offset of bodyOffsets) {
		const at = bodyPoint(offset, x, y, z, scale, body);
		brightest = Math.max(brightest, torchBrightness(torch, at.x, at.y, at.z, sample));
	}
	return brightest;
}

// How brightly the torch lights the dimmest part of a body, so a discovery counts as found only once all of it is lit.
export function torchOnWholeBody(
	torch: Readonly<TorchLight>,
	x: number,
	y: number,
	z: number,
	scale: number,
	body: Readonly<BodyShape>,
	sample: LightSample,
): number {
	let dimmest = Number.POSITIVE_INFINITY;
	for (const offset of bodyOffsets) {
		const at = bodyPoint(offset, x, y, z, scale, body);
		dimmest = Math.min(dimmest, torchBrightness(torch, at.x, at.y, at.z, sample));
	}
	return dimmest;
}

// How brightly the beam alone lights the brightest part of a body. The glow surrounds the spark wherever it points, so
// only the beam says the torch is aimed at something.
export function beamOnBody(
	torch: Readonly<TorchLight>,
	x: number,
	y: number,
	z: number,
	scale: number,
	body: Readonly<BodyShape>,
	sample: LightSample,
): number {
	let brightest = 0;
	for (const offset of bodyOffsets) {
		const at = bodyPoint(offset, x, y, z, scale, body);
		sampleLight(torch.shape, at.x, at.y, at.z, sample);
		brightest = Math.max(brightest, sample.beam * torch.beamIntensity);
	}
	return brightest;
}

// Whether any part of a body is inside the light at all.
export function bodyInLight(
	shape: Readonly<LightShape>,
	x: number,
	y: number,
	z: number,
	scale: number,
	body: Readonly<BodyShape>,
	sample: LightSample,
): boolean {
	for (const offset of bodyOffsets) {
		const at = bodyPoint(offset, x, y, z, scale, body);
		if (sampleLight(shape, at.x, at.y, at.z, sample).light > 0)
			return true;
	}
	return false;
}

// Eyes are put out as the torch lights the animal, because once its body shows it is seen and the glint would
// only look like a lamp. Returns how much of the glint is left, from 1 down to 0 at the given brightness.
export function eyeshineUnderTorch(brightness: number, putOut: number): number {
	return 1 - smoothstep(putOut * eyeshineFadeFrom, putOut, brightness);
}

// Whether the torch is bright enough at a point to startle eyes there, or to keep eyes from appearing.
export function startlesEyes(brightness: number, putOut: number): boolean {
	return brightness >= putOut * eyeshineFadeFrom;
}
