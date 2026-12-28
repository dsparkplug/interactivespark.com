import type { ThreatSpec } from "./ThreatPose";

// A red-bellied black snake does not rear tall like a cobra: it lifts its neck and head about ten centimetres off the
// ground, held level and facing the threat. So the rise starts a little ahead of the anchor and stays low, and the neck
// bends back down by as much as the body rose. The neck curves round towards the spark, more nearer the head.
export const redBellyBlackSnakeThreat: ThreatSpec = {
	head: "Head",
	lift: [
		{ bone: "Front2", share: 0.1 },
		{ bone: "Front3", share: 0.15 },
		{ bone: "Front4", share: 0.12 },
		{ bone: "Front5", share: 0.08 },
		{ bone: "Front6", share: -0.1 },
		{ bone: "Front7", share: -0.18 },
		{ bone: "Front8", share: -0.15 },
	],
	turn: [
		{ bone: "Front5", share: 0.1 },
		{ bone: "Front6", share: 0.15 },
		{ bone: "Front7", share: 0.2 },
		{ bone: "Front8", share: 0.25 },
	],
	tongue: { mouth: [0.0395, 0.0136, 0.0285], length: 0.07, colour: "#141416" },
};
