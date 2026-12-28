import type { DiscoverySettings } from "../config/schema";
import { smoothstep } from "../shared/smoothstep";
import { type Smother, SmotherStep } from "./smother";

type YowieSettings = DiscoverySettings["yowie"];

// What the visitor's own eyes do as the Yowie's hand closes over the light: the view is shaken and the eyes close, it
// stays black while the visitor is out, and it comes round blurred, doubled and swaying as the eyes flutter open.
export interface FaintView {
	// Whether any of it shows this frame, so the view can be drawn as usual while it does not.
	shown: boolean;
	// Radians the view turns right, tilts up and rolls clockwise, on top of the camera's own aim.
	yaw: number;
	pitch: number;
	roll: number;
	// How far open the eyes are, from 0 (shut, so the screen is black) to 1.
	lids: number;
	// How dim the view is through open eyes, from 0 (black) to 1 (as usual).
	brightness: number;
	// How far the view is smeared, as a share of the screen's height, and where a second, ghost image of it sits.
	blur: number;
	ghostX: number;
	ghostY: number;
}

export function faintView(): FaintView {
	return { shown: false, yaw: 0, pitch: 0, roll: 0, lids: 1, brightness: 1, blur: 0, ghostX: 0, ghostY: 0 };
}

// The eyes close over the last of the light going out.
const lidsCloseFrom = 0.3;
// The view dims and smears a little as the visitor is knocked out.
const knockedBlur = 0.5;
const knockedDim = 0.5;
// Shares of the wake, and how far open the eyes are at each: they open a crack, close, open further, droop, then open.
const flutter = [
	{ at: 0, open: 0 },
	{ at: 0.15, open: 0.35 },
	{ at: 0.25, open: 0.05 },
	{ at: 0.45, open: 0.6 },
	{ at: 0.55, open: 0.45 },
	{ at: 0.8, open: 1 },
] as const;
// The view starts the wake this dim, clears from this share of it, and stops swaying by its end.
const wakeDim = 0.45;
const clearFrom = 0.3;
const steadyFrom = 0.2;
// The ghost image sits this far from the view, as a share of the blur, and drifts round it at these rates.
const ghostShare = 0.7;
const ghostRateX = 0.9;
const ghostRateY = 0.7;
// Rates in cycles a second of the slow sway as the visitor comes round.
const swayRollRate = 0.35;
const swayPitchRate = 0.22;
const swayPitchShare = 0.5;
// The shake is a few sines at unrelated rates in cycles a second, weighted so their sum stays within 1.
const shakeWaves = [
	{ rate: 13.1, weight: 0.5 },
	{ rate: 21.7, weight: 0.3 },
	{ rate: 34.3, weight: 0.2 },
] as const;
const yawPhase = 0;
const pitchPhase = 1.7;
const rollPhase = 3.1;

// Sets `out` from the smother and the time, in seconds, that the shake and sway follow.
export function updateFaintView(out: FaintView, state: Readonly<Smother>, settings: Readonly<YowieSettings>, time: number): void {
	resetFaintView(out);
	switch (state.step) {
		case SmotherStep.Off:
			return;
		case SmotherStep.Closing:
			knockOut(out, share(state.time, settings.smotherTime), settings, time);
			break;
		case SmotherStep.Dark:
			out.lids = 0;
			break;
		case SmotherStep.Returning:
			wake(out, share(state.time, settings.wakeTime), settings, time);
			break;
	}
	out.shown = true;
}

function resetFaintView(out: FaintView): void {
	out.shown = false;
	out.yaw = 0;
	out.pitch = 0;
	out.roll = 0;
	out.lids = 1;
	out.brightness = 1;
	out.blur = 0;
	out.ghostX = 0;
	out.ghostY = 0;
}

function share(time: number, duration: number): number {
	return duration > 0 ? Math.min(1, time / duration) : 1;
}

function knockOut(out: FaintView, progress: number, settings: Readonly<YowieSettings>, time: number): void {
	out.yaw = settings.shake * shake(time, yawPhase);
	out.pitch = settings.shake * shake(time, pitchPhase);
	out.roll = settings.shake * shake(time, rollPhase);
	out.lids = 1 - smoothstep(lidsCloseFrom, 1, progress);
	out.brightness = 1 - knockedDim * progress;
	out.blur = settings.wakeBlur * knockedBlur * progress;
}

function wake(out: FaintView, progress: number, settings: Readonly<YowieSettings>, time: number): void {
	const unsteady = 1 - smoothstep(steadyFrom, 1, progress);
	out.roll = settings.sway * unsteady * Math.sin(time * swayRollRate * Math.PI * 2);
	out.pitch = settings.sway * swayPitchShare * unsteady * Math.sin(time * swayPitchRate * Math.PI * 2);
	out.lids = lidsAt(progress);
	out.brightness = wakeDim + (1 - wakeDim) * smoothstep(0, 1, progress);
	out.blur = settings.wakeBlur * (1 - smoothstep(clearFrom, 1, progress));
	out.ghostX = out.blur * ghostShare * Math.cos(time * ghostRateX);
	out.ghostY = out.blur * ghostShare * Math.sin(time * ghostRateY);
}

function shake(time: number, phase: number): number {
	let sum = 0;
	for (const wave of shakeWaves)
		sum += wave.weight * Math.sin(time * wave.rate * Math.PI * 2 + phase * wave.rate);
	return sum;
}

function lidsAt(progress: number): number {
	let from: (typeof flutter)[number] = flutter[0];
	for (const to of flutter) {
		if (progress <= to.at)
			return from.open + (to.open - from.open) * smoothstep(from.at, to.at, progress);
		from = to;
	}
	return 1;
}
