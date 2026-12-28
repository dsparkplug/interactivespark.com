import { vec3 } from "three/tsl";
import { describe, expect, it } from "vitest";
import { evaluateFloat, evaluateNode } from "../../test/evaluateNode";
import { torchBrightness } from "../discoveries/reach";
import { setVec3 } from "../shared/vec3";
import * as cpu from "../simulation/LightShape";
import { SparkField } from "./SparkField";
import * as gpu from "./sparkLight";

// A torch at (1, 0.5, 2) aimed along +x and a little down, with a 30 degree beam and a 12 m range.
function torch(): cpu.LightShape {
	const shape = cpu.lightShape();
	setVec3(shape.glowCentre, 1, 0.5, 2);
	shape.glowRadius = 2;
	shape.core = 0.5;
	setVec3(shape.origin, 1, 0.5, 2);
	const length = Math.hypot(1, 0.2);
	setVec3(shape.direction, 1 / length, -0.2 / length, 0);
	shape.edgeCosine = Math.cos((15 * Math.PI) / 180);
	shape.innerCosine = Math.cos((9 * Math.PI) / 180);
	shape.range = 12;
	shape.fullDistance = 2;
	shape.decay = 2;
	return shape;
}

// Inside the core, across the glow's edge, beyond it, down the beam, at the beam's edge and range, and behind it.
const points: readonly (readonly [number, number, number])[] = [
	[1, 0.5, 2],
	[1.4, 0.5, 2.2],
	[2.5, 0, 2.6],
	[-0.5, 1, 0.4],
	[4, -0.1, 2],
	[7, -0.7, 2.6],
	[9, -1.1, 4],
	[12.5, -1.8, 2],
	[-3, 0.5, 2],
];

function compare(shape: cpu.LightShape): void {
	const field = new SparkField();
	field.applyShape(shape);
	for (const [x, y, z] of points) {
		const expected = cpu.sampleLight(shape, x, y, z, cpu.lightSample());
		const sample = gpu.sampleLight(field, vec3(x, y, z));

		expect(evaluateFloat(sample.glowRatio), `glowRatio at ${x}, ${y}, ${z}`).toBeCloseTo(expected.glowRatio, 5);
		expect(evaluateFloat(sample.glow), `glow at ${x}, ${y}, ${z}`).toBeCloseTo(expected.glow, 5);
		expect(evaluateFloat(sample.beam), `beam at ${x}, ${y}, ${z}`).toBeCloseTo(expected.beam, 5);
		expect(evaluateFloat(gpu.shadedGlow(sample)), `shaded glow at ${x}, ${y}, ${z}`).toBeCloseTo(cpu.shadedGlow(expected), 5);
	}
}

describe("sparkLight", () => {
	it("lights each point as the simulation's light shape does", () => {
		compare(torch());
	});

	it("agrees with the simulation when the beam's edges meet and the glow is all core", () => {
		const shape = torch();
		shape.innerCosine = shape.edgeCosine;
		shape.core = 1;

		compare(shape);
	});

	it("agrees with the simulation when the glow and the beam have no size", () => {
		const shape = torch();
		shape.glowRadius = 0;
		shape.range = 0;

		compare(shape);
	});

	// The simulation folds how much light is left into the intensities, as SparkLight does, so the shading must not
	// apply it again.
	it.each([1, 0.5, 0.2])("shades each point as brightly as the rules measure, with %f of the light left", (lit) => {
		const shape = torch();
		const light = { shape, glowIntensity: 3 * lit, beamIntensity: 12 * lit };
		const field = new SparkField();
		field.applyShape(shape);
		field.lit.value = lit;
		field.glowColour.value.setRGB(1, 1, 1).multiplyScalar(light.glowIntensity);
		field.beamColour.value.setRGB(1, 1, 1).multiplyScalar(light.beamIntensity);

		for (const [x, y, z] of points) {
			const shading = evaluateNode(gpu.sparkShading(field, vec3(x, y, z)));
			const red = Array.isArray(shading) ? shading[0] : shading;

			expect(red, `shading at ${x}, ${y}, ${z}`).toBeCloseTo(torchBrightness(light, x, y, z, cpu.lightSample()), 5);
		}
	});

	it("lights the ground as the torch would with every height taken out, whatever the height of the point", () => {
		const shape = torch();
		const field = new SparkField();
		field.applyShape(shape);
		const flat = torch();
		flat.glowCentre.y = 0;
		flat.origin.y = 0;
		setVec3(flat.direction, 1, 0, 0);

		for (const [x, y, z] of points) {
			const expected = cpu.sampleLight(flat, x, 0, z, cpu.lightSample());
			const sample = gpu.sampleLightFlat(field, vec3(x, y, z));

			expect(evaluateFloat(sample.glowRatio), `glowRatio at ${x}, ${y}, ${z}`).toBeCloseTo(expected.glowRatio, 5);
			expect(evaluateFloat(sample.glow), `glow at ${x}, ${y}, ${z}`).toBeCloseTo(expected.glow, 5);
			expect(evaluateFloat(sample.beam), `beam at ${x}, ${y}, ${z}`).toBeCloseTo(expected.beam, 5);
		}
	});

	it("fades the light drawn from the shape alone as the light goes out", () => {
		const shape = torch();
		const field = new SparkField();
		field.applyShape(shape);
		const [x, y, z] = [4, -0.1, 2];
		const full = evaluateFloat(gpu.sparkLight(field, vec3(x, y, z)));

		field.lit.value = 0.5;

		expect(full).toBeGreaterThan(0);
		expect(evaluateFloat(gpu.sparkLight(field, vec3(x, y, z)))).toBeCloseTo(full / 2, 5);
	});
});
