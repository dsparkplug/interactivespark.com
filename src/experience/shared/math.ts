import type { Viewport } from "../types/Viewport";
import { damp } from "./Spring";

export function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

// The same angle in radians, brought into -π to π.
export function wrapAngle(angle: number): number {
	return Math.atan2(Math.sin(angle), Math.cos(angle));
}

// A turn taken the shorter way round, limited to the given turn either way.
export function clampedTurn(turn: number, limit: number): number {
	return clamp(wrapAngle(turn), -limit, limit);
}

// damp for an angle, turning the shorter way round to the target.
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
	return wrapAngle(damp(current, current + wrapAngle(target - current), lambda, dt));
}

export function degreesToRadians(degrees: number): number {
	return degrees * (Math.PI / 180);
}

// The tangent of half the vertical field of view: half the view's height at a depth of one.
export function tanHalfFov(viewport: Readonly<Viewport>): number {
	return Math.tan(degreesToRadians(viewport.fov / 2));
}
