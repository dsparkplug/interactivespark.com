import type { DiscoverySettings } from "../../config/schema";
import { yawAlong } from "../../procedural/yawAlong";
import { clampedTurn } from "../../shared/math";
import { damp } from "../../shared/Spring";

type ThreatRates = Pick<DiscoverySettings, "threatRise" | "threatSettle">;

// The level rises quickly towards its target and falls slowly, so the animal reacts at once and calms down gradually.
export function stepThreat(level: number, target: number, dt: number, settings: Readonly<ThreatRates>): number {
	return damp(level, target, target > level ? settings.threatRise : settings.threatSettle, dt);
}

// The turn about the vertical, in radians, that brings a head round to face a point offset by (dx, dz) in the same
// frame, limited to the given turn either way. Facing is the head's own turn from +X, so a model turned towards the
// viewer measures from where its head points.
export function turnTowards(dx: number, dz: number, facing: number, limit: number): number {
	if (dx === 0 && dz === 0)
		return 0;

	return clampedTurn(yawAlong(dx, dz) - facing, limit);
}

type TongueSettings = Pick<DiscoverySettings, "tongueFrom" | "tongueInterval" | "tongueFlicks" | "tongueFlickTime">;

// How far the tongue is out, from 0 to 1. Once the animal is roused past tongueFrom it flicks in bursts: a few quick
// flicks, then a pause until the next burst.
export function tongueExtension(time: number, level: number, settings: Readonly<TongueSettings>): number {
	if (level < settings.tongueFrom || settings.tongueFlicks === 0)
		return 0;

	const phase = ((time % settings.tongueInterval) + settings.tongueInterval) % settings.tongueInterval;
	const flick = Math.floor(phase / settings.tongueFlickTime);
	if (flick >= settings.tongueFlicks)
		return 0;

	return Math.sin(Math.PI * (phase / settings.tongueFlickTime - flick));
}
