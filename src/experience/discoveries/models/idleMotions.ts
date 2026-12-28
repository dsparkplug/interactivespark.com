import { ModelAxis } from "../../types/Assets";
import type { BoneMotion } from "./BoneIdle";

interface ChainMotion {
	prefix: string;
	first?: number;
	count: number;
	axis: ModelAxis;
	amplitude: number;
	speed: number;
	lagStep: number;
	lagStart?: number;
}

// A wave along bones named <prefix>1, <prefix>2 and so on, or from <prefix><first>, each lagging the one before it.
function chain(spec: ChainMotion): BoneMotion[] {
	return Array.from({ length: spec.count }, (_, index) => ({
		bone: `${spec.prefix}${(spec.first ?? 1) + index}`,
		axis: spec.axis,
		amplitude: spec.amplitude,
		speed: spec.speed,
		lag: (spec.lagStart ?? 0) + index * spec.lagStep,
	}));
}

// Breathing in the neck, a slow look around led by the neck, and a gentle wave along the tail. The chest is left
// still because the legs hang from it.
export const lyrebirdIdle: readonly BoneMotion[] = [
	{ bone: "Neck1", axis: ModelAxis.Side, amplitude: 0.02, speed: 1.5 },
	{ bone: "Neck2", axis: ModelAxis.Up, amplitude: 0.12, speed: 0.35 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.25, speed: 0.35, lag: 0.3 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.08, speed: 0.23 },
	{ bone: "TailBase", axis: ModelAxis.Side, amplitude: 0.03, speed: 0.5 },
	...chain({ prefix: "UpperLyre", count: 5, axis: ModelAxis.Up, amplitude: 0.04, speed: 0.8, lagStep: 0.35 }),
	...chain({ prefix: "LowerLyre", count: 5, axis: ModelAxis.Up, amplitude: 0.04, speed: 0.8, lagStep: 0.35, lagStart: 0.6 }),
	...chain({ prefix: "Filaments", count: 2, axis: ModelAxis.Up, amplitude: 0.05, speed: 0.8, lagStep: 0.35, lagStart: 0.3 }),
];

// A curious look around while peering down from the branch, and the hanging tail swinging gently from side to side.
export const possumIdle: readonly BoneMotion[] = [
	{ bone: "Neck", axis: ModelAxis.Side, amplitude: 0.02, speed: 1.6 },
	{ bone: "Neck", axis: ModelAxis.Up, amplitude: 0.1, speed: 0.4 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.22, speed: 0.4, lag: 0.3 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.08, speed: 0.27 },
	...chain({ prefix: "Tail", count: 4, axis: ModelAxis.Forward, amplitude: 0.05, speed: 0.7, lagStep: 0.4 }),
	...chain({ prefix: "Tail", count: 4, axis: ModelAxis.Side, amplitude: 0.03, speed: 0.45, lagStep: 0.4, lagStart: 1 }),
];

// A slow, sleepy turn of the head while the arms and legs keep their grip on the trunk.
export const koalaIdle: readonly BoneMotion[] = [
	{ bone: "Neck", axis: ModelAxis.Side, amplitude: 0.015, speed: 1.2 },
	{ bone: "Neck", axis: ModelAxis.Up, amplitude: 0.06, speed: 0.25 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.18, speed: 0.25, lag: 0.3 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.05, speed: 0.18 },
];

// A slow walk on the spot, as the wombat's clip walks. The legs step in diagonal pairs, each knee swinging a quarter of
// a step after its hip so the foot lifts as it comes forward, while the body rolls and sways and the snout sweeps
// from side to side, sniffing.
const echidnaStep = 4.5;

function echidnaLeg(prefix: string, lag: number): BoneMotion[] {
	return [
		{ bone: `${prefix}1`, axis: ModelAxis.Side, amplitude: 0.35, speed: echidnaStep, lag, drift: 0 },
		{ bone: `${prefix}2`, axis: ModelAxis.Side, amplitude: 0.25, speed: echidnaStep, lag: lag + Math.PI / 2, drift: 0 },
	];
}

export const echidnaIdle: readonly BoneMotion[] = [
	...echidnaLeg("LeftFrontLeg", 0),
	...echidnaLeg("RightHindLeg", 0),
	...echidnaLeg("RightFrontLeg", Math.PI),
	...echidnaLeg("LeftHindLeg", Math.PI),
	{ bone: "Root", axis: ModelAxis.Forward, amplitude: 0.04, speed: echidnaStep, drift: 0 },
	{ bone: "Spine1", axis: ModelAxis.Up, amplitude: 0.05, speed: echidnaStep, lag: Math.PI / 2, drift: 0 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.15, speed: 0.9 },
	{ bone: "Head", axis: ModelAxis.Side, amplitude: 0.06, speed: echidnaStep, lag: Math.PI / 2, drift: 0 },
	{ bone: "Snout1", axis: ModelAxis.Side, amplitude: 0.05, speed: 2.2 },
	...chain({ prefix: "Snout", count: 3, axis: ModelAxis.Up, amplitude: 0.05, speed: 0.9, lagStep: 0.3, lagStart: 0.3 }),
];

// Wide-eyed glances over its shoulder while it grips the trunk, and the hanging tail swaying slightly.
export const sugarGliderIdle: readonly BoneMotion[] = [
	{ bone: "Neck", axis: ModelAxis.Side, amplitude: 0.015, speed: 1.6 },
	{ bone: "Neck", axis: ModelAxis.Up, amplitude: 0.06, speed: 0.3 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.15, speed: 0.3, lag: 0.3 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.06, speed: 0.21 },
	...chain({ prefix: "Tail", count: 5, axis: ModelAxis.Side, amplitude: 0.04, speed: 0.6, lagStep: 0.35 }),
];

// Almost motionless, as a frogmouth is: slow breathing and a very slow turn and tilt of the head.
export const frogmouthIdle: readonly BoneMotion[] = [
	{ bone: "Neck", axis: ModelAxis.Side, amplitude: 0.01, speed: 1.2 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.1, speed: 0.15 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.04, speed: 0.12 },
	{ bone: "Tail1", axis: ModelAxis.Side, amplitude: 0.02, speed: 0.4 },
];

// Alert: gentle breathing and a wide, slow turn of the head to look around, over a still body, tail and feet.
export const boobookIdle: readonly BoneMotion[] = [
	{ bone: "Chest", axis: ModelAxis.Side, amplitude: 0.01, speed: 1.3 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.35, speed: 0.3 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.05, speed: 0.21 },
];

// Asleep: slow breathing, and the sunken head nodding very slightly. The legs hang from the root, so the feet keep still.
export const crimsonRosellaIdle: readonly BoneMotion[] = [
	{ bone: "Chest", axis: ModelAxis.Side, amplitude: 0.015, speed: 1.1 },
	{ bone: "Head", axis: ModelAxis.Side, amplitude: 0.03, speed: 0.25 },
];

// At rest on its web: now and then a front leg or a back one eases, by well under a millimetre at the foot.
export const gardenOrbWeaverIdle: readonly BoneMotion[] = [
	{ bone: "LeftFoot1", axis: ModelAxis.Up, amplitude: 0.012, speed: 0.35 },
	{ bone: "RightFoot2", axis: ModelAxis.Up, amplitude: 0.012, speed: 0.27, lag: 2 },
	{ bone: "RightFoot4", axis: ModelAxis.Up, amplitude: 0.008, speed: 0.19, lag: 4 },
];

// Alert and curious: the long neck sways and bobs as the head turns to look around, the body breathes, and the
// plumage at the rump stirs.
export const emuIdle: readonly BoneMotion[] = [
	{ bone: "Spine", axis: ModelAxis.Side, amplitude: 0.015, speed: 1.3 },
	{ bone: "Chest", axis: ModelAxis.Up, amplitude: 0.05, speed: 0.3 },
	{ bone: "Neck", axis: ModelAxis.Side, amplitude: 0.1, speed: 0.5 },
	{ bone: "Neck", axis: ModelAxis.Up, amplitude: 0.15, speed: 0.3, lag: 0.2 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.35, speed: 0.3, lag: 0.4 },
	{ bone: "Head", axis: ModelAxis.Side, amplitude: 0.1, speed: 0.5, lag: 0.6 },
	{ bone: "Head", axis: ModelAxis.Forward, amplitude: 0.08, speed: 0.21 },
	...chain({ prefix: "Tail", count: 2, axis: ModelAxis.Up, amplitude: 0.04, speed: 0.6, lagStep: 0.4 }),
];

// Lying still and watchful: the raised head turns slowly from side to side and the tip of the tail stirs.
export const redBellyBlackSnakeIdle: readonly BoneMotion[] = [
	{ bone: "Front7", axis: ModelAxis.Up, amplitude: 0.05, speed: 0.3 },
	{ bone: "Head", axis: ModelAxis.Up, amplitude: 0.12, speed: 0.3, lag: 0.4 },
	{ bone: "Head", axis: ModelAxis.Side, amplitude: 0.03, speed: 0.2 },
	...chain({ prefix: "Tail", first: 12, count: 4, axis: ModelAxis.Up, amplitude: 0.06, speed: 0.5, lagStep: 0.4 }),
];
