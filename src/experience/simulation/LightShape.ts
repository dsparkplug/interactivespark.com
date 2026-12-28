import { clamp } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { type Vec3, vec3 } from "../shared/vec3";

// The spark's light as a torch: a small glow round the spark and a cone of light thrown from it.
export interface LightShape {
	glowCentre: Vec3;
	glowRadius: number;
	// The part of the glow at full strength, as a fraction of its radius.
	core: number;
	origin: Vec3;
	// A unit vector down the middle of the beam.
	direction: Vec3;
	// Cosines of the angle from the middle of the beam to its edge, and to where it reaches full strength.
	edgeCosine: number;
	innerCosine: number;
	range: number;
	// The beam is at full strength up to this distance and fades with distance to the power `decay` beyond it.
	fullDistance: number;
	decay: number;
}

export interface LightSample {
	// Distance from the glow's centre as a fraction of its radius.
	glowRatio: number;
	glow: number;
	beam: number;
	// How lit the point is, from 0 to 1: the brighter of the glow and the beam.
	light: number;
}

const degenerate = 1e-4;

export function lightShape(): LightShape {
	return {
		glowCentre: vec3(),
		glowRadius: 1,
		core: 0.55,
		origin: vec3(),
		direction: vec3(0, 0, 1),
		edgeCosine: 1,
		innerCosine: 1,
		range: 0,
		fullDistance: 1,
		decay: 2,
	};
}

export function lightSample(): LightSample {
	return { glowRatio: 0, glow: 0, beam: 0, light: 0 };
}

function glowAt(shape: Readonly<LightShape>, distance: number): number {
	return 1 - smoothstep(shape.core * shape.glowRadius, shape.glowRadius, distance);
}

function coneAt(shape: Readonly<LightShape>, ox: number, oy: number, oz: number, distance: number): number {
	const { direction } = shape;
	return smoothstep(shape.edgeCosine, shape.innerCosine, (ox * direction.x + oy * direction.y + oz * direction.z) / distance);
}

// Three's own range window, (1 - (d / range)^4)^2, ends the beam smoothly at its range.
function beamAt(shape: Readonly<LightShape>, ox: number, oy: number, oz: number): number {
	const distance = Math.max(degenerate, Math.hypot(ox, oy, oz));
	const cone = coneAt(shape, ox, oy, oz, distance);
	const fade = Math.min(1, (shape.fullDistance / distance) ** shape.decay);
	const ratio = distance / Math.max(degenerate, shape.range);
	const window = clamp(1 - ratio ** 4, 0, 1) ** 2;
	return cone * fade * window;
}

export function sampleLight(shape: Readonly<LightShape>, x: number, y: number, z: number, out: LightSample): LightSample {
	const { glowCentre, origin } = shape;
	const distance = Math.hypot(x - glowCentre.x, y - glowCentre.y, z - glowCentre.z);
	out.glowRatio = distance / Math.max(degenerate, shape.glowRadius);
	out.glow = glowAt(shape, distance);
	out.beam = beamAt(shape, x - origin.x, y - origin.y, z - origin.z);
	out.light = Math.max(out.glow, out.beam);
	return out;
}

// The glow as surfaces are shaded by it: softened again towards its edge, so it does not look like a flat stage light.
export function shadedGlow(sample: Readonly<LightSample>): number {
	return sample.glow * (1 - smoothstep(0, 1, sample.glowRatio));
}

// Writes `count` points (x then z) round the glow seen from above.
export function traceGlow(shape: Readonly<LightShape>, count: number, out: Float32Array): void {
	const { glowCentre } = shape;
	const radius = shape.glowRadius;
	for (let i = 0; i < count; i++) {
		const angle = (i / count) * Math.PI * 2;
		out[i * 2] = glowCentre.x + Math.cos(angle) * radius;
		out[i * 2 + 1] = glowCentre.z + Math.sin(angle) * radius;
	}
}

// The origin and the two ends of the arc.
export const beamTraceMinimum = 3;

// Writes `count` points (x then z) round the beam seen from above: its origin, then the arc across its edge at its
// range, so a closed loop through them draws the cone's sides.
export function traceBeam(shape: Readonly<LightShape>, count: number, out: Float32Array): void {
	if (count < beamTraceMinimum)
		throw new RangeError(`traceBeam needs at least ${beamTraceMinimum} points, not ${count}`);

	const { origin, direction } = shape;
	const heading = Math.atan2(direction.x, direction.z);
	const spread = Math.acos(clamp(shape.edgeCosine, -1, 1));
	out[0] = origin.x;
	out[1] = origin.z;
	for (let i = 1; i < count; i++) {
		const angle = heading - spread + (2 * spread * (i - 1)) / (count - 2);
		out[i * 2] = origin.x + Math.sin(angle) * shape.range;
		out[i * 2 + 1] = origin.z + Math.cos(angle) * shape.range;
	}
}
