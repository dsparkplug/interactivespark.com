import { abs, dot, float, length, max, min, positionWorld, pow, select, smoothstep, step, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { SparkField } from "./SparkField";

const degenerate = 1e-4;

// A port of simulation/LightShape.ts with the same names, so what is drawn lit and what the rules call lit agree.
export interface LightSample {
	// Distance from the glow's centre as a fraction of its radius, for surfaces that shape the glow their own way.
	glowRatio: Node<"float">;
	glow: Node<"float">;
	beam: Node<"float">;
}

// WGSL leaves smoothstep undefined when its edges meet, so this becomes a step there, as shared/smoothstep does.
function edgeStep(edge0: Node<"float">, edge1: Node<"float">, value: Node<"float">): Node<"float"> {
	return select(edge1.lessThanEqual(edge0), step(edge0, value), smoothstep(edge0, edge1, value));
}

function glowAt(field: SparkField, distance: Node<"float">): Node<"float"> {
	return float(1).sub(edgeStep(field.core.mul(field.glowRadius), field.glowRadius, distance));
}

function glowRatioAt(field: SparkField, distance: Node<"float">): Node<"float"> {
	return distance.div(max(field.glowRadius, degenerate));
}

// Three's own range window, (1 - (d / range)^4)^2, ends the beam smoothly at its range.
function beamAt(field: SparkField, offset: Node<"vec3">, direction: Node<"vec3">): Node<"float"> {
	const distance = max(length(offset), degenerate);
	const cone = edgeStep(field.edgeCosine, field.innerCosine, dot(offset, direction).div(distance));
	const fade = min(float(1), pow(field.fullDistance.div(distance), field.decay));
	const ratio = distance.div(max(field.beamRange, degenerate));
	const window = float(1).sub(ratio.pow(4)).clamp(0, 1);
	return cone.mul(fade).mul(window.mul(window));
}

// The torch's shape at a point, as the simulation samples it. How much of the light is left is applied once by each
// user: the shading through the intensities, which already carry it, and effects drawn from the shape alone, such as
// the ground's contours and the outlines, by multiplying by field.lit, so a smothered torch lights nothing.
export function sampleLight(field: SparkField, position: Node<"vec3">): LightSample {
	const distance = length(position.sub(field.glowCentre));
	return {
		glowRatio: glowRatioAt(field, distance),
		glow: glowAt(field, distance),
		beam: beamAt(field, position.sub(field.beamOrigin), field.beamDirection),
	};
}

// The same light seen from above, for the ground, so hills do not show in it. The rules have no use for it.
export function sampleLightFlat(field: SparkField, position: Node<"vec3">): LightSample {
	const distance = length(position.sub(field.glowCentre).xz);
	const offset = position.sub(field.beamOrigin);
	const aim = field.beamDirection;
	const direction = vec3(aim.x, 0, aim.z).div(max(length(aim.xz), degenerate));
	return {
		glowRatio: glowRatioAt(field, distance),
		glow: glowAt(field, distance),
		beam: beamAt(field, vec3(offset.x, 0, offset.z), direction),
	};
}

// The bright ring the pulse sends out, at the pulse's current strength.
export function pulseRing(field: SparkField, position: Node<"vec3">): Node<"float"> {
	const fromRing = abs(length(position.sub(field.pulseOrigin)).sub(field.pulseRadius));
	return float(1).sub(smoothstep(float(0), field.pulseWidth, fromRing)).mul(field.pulseStrength);
}

// Full near the spark and in the beam, fading to nothing beyond, so whatever uses it emerges from darkness.
export function sparkLight(field: SparkField, position: Node<"vec3"> = positionWorld): Node<"float"> {
	const sample = sampleLight(field, position);
	return max(sample.glow, sample.beam).mul(field.lit);
}

export function shadedGlow(sample: LightSample): Node<"float"> {
	return sample.glow.mul(float(1).sub(smoothstep(float(0), float(1), sample.glowRatio)));
}

// The light the forest and models receive from the torch, as a colour: the shaded glow plus the beam, each at its own
// brightness. The discovery rules measure the same sum (discoveries/reach.ts, torchBrightness).
export function sparkShading(field: SparkField, position: Node<"vec3"> = positionWorld): Node<"vec3"> {
	const sample = sampleLight(field, position);
	return field.glowColour.mul(shadedGlow(sample)).add(field.beamColour.mul(sample.beam));
}
