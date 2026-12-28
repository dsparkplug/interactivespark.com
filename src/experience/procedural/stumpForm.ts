import { clamp } from "../shared/math";
import type { StumpInstance } from "../types/ForestChunk";

// How much wider a stump is at the ground than at its cut, as a share of its radius.
const stumpFlare = 0.35;
// A stump is drawn from this share of its height below the ground, so it never shows a gap on a slope.
export const stumpBuried = 0.15;
export const stumpSides = 14;
const wobbleMax = 1.1;
// How much higher than its middle the edge of a unit stump's sloping cut is, on its highest side.
const stumpCutSlope = 0.06;
// The highest a stump's cut reaches, as a share of its height.
export const stumpCutTop = 1 + stumpCutSlope;

// A stump's radius at a share of the way up it, 0 at the ground and 1 at the cut, as a multiple of its radius. The
// flare dies away quickly, as a trunk's buttress does.
export function stumpProfile(t: number): number {
	const below = 1 - clamp(t, 0, 1);
	return 1 + stumpFlare * below * below * below;
}

// A trunk is never quite round. The angle is in the stump's own frame, around its Y axis from +X towards +Z.
export function stumpWobble(angle: number): number {
	return 1 + 0.06 * Math.sin(3 * angle + 1) + 0.04 * Math.sin(5 * angle + 2);
}

// The distance from a stump's centre to its drawn bark at a height above the ground, in a direction in the world. A
// stump turned by its rotation draws world angle a at angle a + rotation of its own frame.
export function stumpRadius(stump: StumpInstance, height: number, angle: number): number {
	return stump.radius * stumpProfile(height / stump.height) * stumpWobble(angle + stump.rotation);
}

// The height of a unit stump's cut, at an angle in its own frame and a share of the way out from its middle to its bark.
export function stumpCut(angle: number, out: number): number {
	return 1 + stumpCutSlope * Math.cos(angle) * out;
}

// The height of a stump's cut above the ground, in a direction in the world.
export function stumpCutHeight(stump: StumpInstance, angle: number, out: number): number {
	return stump.height * stumpCut(angle + stump.rotation, out);
}

// The furthest a stump's foot reaches from its centre in any direction.
export function stumpReach(stump: StumpInstance): number {
	return stump.radius * stumpProfile(0) * wobbleMax;
}
