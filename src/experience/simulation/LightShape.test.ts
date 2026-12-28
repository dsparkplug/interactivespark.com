import { describe, expect, it } from "vitest";
import { setVec3 } from "../shared/vec3";
import {
	beamTraceMinimum,
	lightSample,
	type LightShape,
	lightShape,
	sampleLight,
	shadedGlow,
	traceBeam,
	traceGlow,
} from "./LightShape";

const halfAngle = (15 * Math.PI) / 180;

// A torch at the origin pointing along +x with a 30 degree beam, its full strength out to 2 m and a 30 m range.
function torch(): LightShape {
	const shape = lightShape();
	shape.glowRadius = 2;
	shape.core = 0.5;
	setVec3(shape.direction, 1, 0, 0);
	shape.edgeCosine = Math.cos(halfAngle);
	shape.innerCosine = Math.cos(halfAngle * 0.6);
	shape.range = 30;
	shape.fullDistance = 2;
	shape.decay = 2;
	return shape;
}

function beamAt(shape: LightShape, x: number, y: number, z: number): number {
	return sampleLight(shape, x, y, z, lightSample()).beam;
}

describe("LightShape", () => {
	it("lights the glow fully inside its core and not at all beyond its radius", () => {
		const shape = torch();

		expect(sampleLight(shape, 0, 0, -0.9, lightSample()).glow).toBe(1);
		expect(sampleLight(shape, 0, 0, -2.1, lightSample()).glow).toBe(0);
	});

	it("shades the glow softer towards its edge, full at the centre and none at its radius", () => {
		const shape = torch();

		const centre = shadedGlow(sampleLight(shape, 0, 0, 0, lightSample()));
		const core = sampleLight(shape, 0, 0, -0.9, lightSample());
		const edge = shadedGlow(sampleLight(shape, 0, 0, -2, lightSample()));

		expect(centre).toBe(1);
		expect(shadedGlow(core)).toBeLessThan(core.glow);
		expect(edge).toBe(0);
	});

	it("is at full strength down the middle of the beam up to the full distance", () => {
		const shape = torch();

		expect(beamAt(shape, 1, 0, 0)).toBeCloseTo(1, 3);
		expect(beamAt(shape, 2, 0, 0)).toBeCloseTo(1, 3);
	});

	it("fades with the square of the distance beyond the full distance", () => {
		const shape = torch();
		shape.range = 1e6;

		expect(beamAt(shape, 4, 0, 0)).toBeCloseTo(0.25, 6);
		expect(beamAt(shape, 20, 0, 0)).toBeCloseTo(0.01, 6);
	});

	it("is dark outside the beam's angle and softens between its inner and outer angles", () => {
		const shape = torch();
		const at = (angle: number): number => beamAt(shape, Math.cos(angle) * 2, Math.sin(angle) * 2, 0);

		expect(at(halfAngle * 0.5)).toBeCloseTo(1, 3);
		expect(at(halfAngle * 0.8)).toBeGreaterThan(0);
		expect(at(halfAngle * 0.8)).toBeLessThan(1);
		expect(at(halfAngle * 1.05)).toBe(0);
	});

	it("ends at its range", () => {
		const shape = torch();

		expect(beamAt(shape, 29, 0, 0)).toBeGreaterThan(0);
		expect(beamAt(shape, 30, 0, 0)).toBe(0);
		expect(beamAt(shape, 31, 0, 0)).toBe(0);
	});

	it("has no beam when its range is zero", () => {
		const shape = torch();
		shape.range = 0;

		expect(beamAt(shape, 1, 0, 0)).toBe(0);
	});

	it("calls a point as lit as the brighter of the glow and the beam", () => {
		const shape = torch();
		const sample = sampleLight(shape, 1.8, 0, 0, lightSample());

		expect(sample.light).toBe(Math.max(sample.glow, sample.beam));
	});

	it("gives finite values at the origin", () => {
		const sample = sampleLight(torch(), 0, 0, 0, lightSample());

		expect(Number.isFinite(sample.beam)).toBe(true);
		expect(sample.light).toBe(1);
	});

	it("traces the glow on its radius and the beam from its origin out to its edge at its range", () => {
		const shape = torch();
		setVec3(shape.glowCentre, 1, 0, 2);
		setVec3(shape.origin, 1, 0, 2);
		const count = 16;
		const glow = new Float32Array(count * 2);
		const beam = new Float32Array(count * 2);

		traceGlow(shape, count, glow);
		traceBeam(shape, count, beam);

		for (let i = 0; i < count; i++)
			expect(Math.hypot((glow[i * 2] ?? 0) - 1, (glow[i * 2 + 1] ?? 0) - 2)).toBeCloseTo(2, 5);
		expect([beam[0], beam[1]]).toEqual([1, 2]);
		for (let i = 1; i < count; i++) {
			const x = (beam[i * 2] ?? 0) - 1;
			const z = (beam[i * 2 + 1] ?? 0) - 2;
			expect(Math.hypot(x, z)).toBeCloseTo(30, 4);
			expect(Math.abs(Math.atan2(z, x))).toBeLessThanOrEqual(halfAngle + 1e-6);
		}
		expect(Math.abs(Math.atan2((beam[3] ?? 0) - 2, (beam[2] ?? 0) - 1))).toBeCloseTo(halfAngle, 5);
	});

	it("traces the beam with its fewest points, and refuses fewer than its origin and the arc's two ends", () => {
		const shape = torch();
		const beam = new Float32Array(beamTraceMinimum * 2);

		traceBeam(shape, beamTraceMinimum, beam);

		expect(beam.every(Number.isFinite)).toBe(true);
		expect(Math.atan2(beam[3] ?? 0, beam[2] ?? 0)).toBeCloseTo(halfAngle, 5);
		expect(Math.atan2(beam[5] ?? 0, beam[4] ?? 0)).toBeCloseTo(-halfAngle, 5);
		expect(() => traceBeam(shape, beamTraceMinimum - 1, beam)).toThrow(RangeError);
	});
});
