import type { DiscoverySettings } from "../config/schema";
import { GlowSpriteMaterial } from "./GlowSpriteMaterial";

const eyeFalloff = 1.2;

// The glow of a pair of eyes catching the light, shared by the discoveries and the ambient eyes in the dark.
export function createEyeMaterial(): GlowSpriteMaterial {
	return new GlowSpriteMaterial(eyeFalloff);
}

// Whether eyes are shut at a point on their blink cycle. Each pair adds its own offset to the time. The time is scaled
// by motion, so it stops at a motion of 0, and the eyes then stay open rather than risk stopping inside a blink.
export function isBlinking(time: number, motion: number, settings: Pick<DiscoverySettings, "eyeBlinkPeriod" | "eyeBlinkLength">): boolean {
	return motion > 0 && time % settings.eyeBlinkPeriod < settings.eyeBlinkLength;
}
