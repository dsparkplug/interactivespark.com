import type { BodyShape } from "../types/Discovery";

// Clem Cummings's Bus Shelter A, from his full assembly drawing (ArchivesACT 2016/674, drawing CC1B). The model draws
// the shelter from these, and placement keeps its ground clear with them. The shelter is built facing +X, with angles
// measured from +X, so its opening spans either side of 0 and its back wall is at a half turn.
export const shelterRadius = 1.37;
export const shelterHeight = 2.6;
// The wall stands this far into the ground, so it can sit on ground that falls a little across it.
export const shelterSink = 0.15;
export const wallThickness = 0.075;
export const innerRadius = shelterRadius - wallThickness;
// The wall's ends stand this far either side of the front, so it covers two thirds of the circle.
export const openingHalfAngle = Math.PI / 3;
export const openingHeight = 2.1;
export const roofThickness = 0.1;
export const roofTop = shelterHeight - 0.05;
export const roofUnderside = roofTop - roofThickness;
// The floor stands a little above the ground at the centre, so ground that rises towards the wall stays under it.
export const floorHeight = 0.15;

// A window in each side: a slot with round ends, holding an empty circle above an orange panel.
export const windowAngle = Math.PI / 2;
export const windowRadius = 0.3;
export const windowLow = 0.9;
export const windowHigh = 1.7;

// The bench follows the back wall across a third of the circle.
export const benchHalfAngle = Math.PI / 3;
export const benchHeight = floorHeight + 0.42;
export const benchDepth = 0.38;
export const benchGap = 0.05;
export const backrestTop = floorHeight + 1;

// The light rules measure the inside of the shelter, around the bench where every scene plays, rather than its wall,
// so lighting only the outside of the wall finds nothing. The seven points they test all lie within the wall.
export const shelterBody: Readonly<BodyShape> = { bottom: benchHeight + 0.1, top: benchHeight + 1, side: 0.5 };

// Whether a point lies on the open side of the shelter, given the shelter's centre and the yaw its opening faces.
export function facesOpening(x: number, z: number, facing: number, from: { x: number; z: number }): boolean {
	return (from.x - x) * Math.cos(facing) - (from.z - z) * Math.sin(facing) > 0;
}
