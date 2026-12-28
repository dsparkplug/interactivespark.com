// Radians per second. Trees sway on their own slow period, not with the grass wind.
export const treeSwaySpeed = 0.55;
// Trees sway less across the wind than along it.
export const treeCrossSway = 0.6;

// How far a point on a tree moves along the wind, in metres, at a height share from 0 at the base to 1 at the crown.
// materials/windSway.ts draws the same sway for trunks and the leaf cards hung from them.
export function treeSway(time: number, phase: number, height: number, strength: number): number {
	return Math.sin(time * treeSwaySpeed + phase) * strength * height * height;
}
