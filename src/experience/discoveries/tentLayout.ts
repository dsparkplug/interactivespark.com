// The tent model draws its campfire from these, and placement keeps the fire's ground clear with them. In the tent's
// own frame the fire lies along +X, which placement turns to the anchor's facing.
export const tentLength = 2.1;
const campfireGap = 1.5;
export const campfireDrift = 0.4;
export const stoneRing = 0.32;
export const stoneSize = 0.09;
export const stoneSpread = 1.3;

export const campfireDistance = tentLength / 2 + campfireGap;
export const campfireRadius = stoneRing + stoneSize * stoneSpread + campfireDrift;
