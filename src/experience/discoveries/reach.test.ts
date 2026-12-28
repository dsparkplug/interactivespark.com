import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { smoothstep } from "../shared/smoothstep";
import { setVec3 } from "../shared/vec3";
import { lightSample, lightShape } from "../simulation/LightShape";
import {
	beamOnBody,
	bodyCentre,
	eyeshineDistance,
	eyeshineFor,
	eyeshineUnderTorch,
	pointBody,
	startlesEyes,
	torchBrightness,
	torchOnBody,
	torchOnWholeBody,
} from "./reach";

const config = defaultConfig;

describe("eyeshineFor", () => {
	const settings = config.discoveries;

	it("glints at full strength well within the eyeshine distance and vanishes beyond it", () => {
		const reach = 40;

		expect(eyeshineFor(10, reach, settings)).toBe(1);
		expect(eyeshineFor(reach * (1 + settings.eyeshineFadeStart) / 2, reach, settings)).toBeGreaterThan(0);
		expect(eyeshineFor(reach * (1 + settings.eyeshineFadeStart) / 2, reach, settings)).toBeLessThan(1);
		expect(eyeshineFor(reach + 1, reach, settings)).toBe(0);
	});
});

describe("eyeshineDistance", () => {
	it("is the torch beam's reach while moving, however far the beam reaches on pausing", () => {
		const shorter = withConfig({ light: { beamRange: { moving: 35, longPause: 12 } } });

		expect(eyeshineDistance(shorter.light)).toBe(35);
	});
});

describe("eyeshine under the torch", () => {
	it("measures the torch's brightness as the shaded glow plus the beam, each at its own intensity", () => {
		const shape = lightShape();
		shape.glowRadius = 2;
		setVec3(shape.direction, 1, 0, 0);
		shape.edgeCosine = Math.cos(0.3);
		shape.innerCosine = Math.cos(0.1);
		shape.range = 40;
		shape.fullDistance = 4;
		const torch = { shape, glowIntensity: 2, beamIntensity: 60 };

		expect(torchBrightness(torch, 0, 0, -0.5, lightSample())).toBeCloseTo(2 * (1 - smoothstep(0, 1, 0.25)), 6);
		expect(torchBrightness(torch, 1, 0, 0, lightSample())).toBeCloseTo(2 * (1 - smoothstep(0, 1, 0.5)) + 60, 1);
		expect(torchBrightness(torch, 3, 0, 0, lightSample())).toBeCloseTo(60, 1);
		expect(torchBrightness(torch, 0, 0, -10, lightSample())).toBe(0);
	});

	it("keeps the glint in the dark and puts it out once the body is lit as brightly as the setting", () => {
		expect(eyeshineUnderTorch(0, 6)).toBe(1);
		expect(eyeshineUnderTorch(4, 6)).toBeGreaterThan(0);
		expect(eyeshineUnderTorch(4, 6)).toBeLessThan(1);
		expect(eyeshineUnderTorch(6, 6)).toBe(0);
	});

	it("startles eyes from where the glint starts to fade", () => {
		expect(startlesEyes(1.9, 6)).toBe(false);
		expect(startlesEyes(2, 6)).toBe(true);
	});
});

describe("beamOnBody", () => {
	function torchAlong(direction: readonly [number, number, number]): Parameters<typeof beamOnBody>[0] {
		const shape = lightShape();
		shape.glowRadius = 10;
		setVec3(shape.direction, direction[0], direction[1], direction[2]);
		shape.edgeCosine = Math.cos(0.3);
		shape.innerCosine = Math.cos(0.1);
		shape.range = 40;
		shape.fullDistance = 4;
		return { shape, glowIntensity: 50, beamIntensity: 60 };
	}

	it("measures the beam on a body it is aimed at", () => {
		const brightness = beamOnBody(torchAlong([1, 0, 0]), 3, -bodyCentre, 0, 1, pointBody, lightSample());

		expect(brightness).toBeGreaterThan(50);
	});

	it("ignores the glow on a body the beam is aimed away from", () => {
		const torch = torchAlong([-1, 0, 0]);

		const brightness = beamOnBody(torch, 3, -bodyCentre, 0, 1, pointBody, lightSample());

		expect(torchOnBody(torch, 3, -bodyCentre, 0, 1, pointBody, lightSample())).toBeGreaterThan(0);
		expect(brightness).toBe(0);
	});
});

describe("torchOnBody", () => {
	// A narrow beam along +x at the height of the anchor, which lights the bottom of a tall body three metres away but
	// misses its middle.
	function lowBeam(): Parameters<typeof torchOnBody>[0] {
		const shape = lightShape();
		shape.glowRadius = 0.01;
		setVec3(shape.direction, 1, 0, 0);
		shape.edgeCosine = Math.cos(0.1);
		shape.innerCosine = Math.cos(0.05);
		shape.range = 40;
		shape.fullDistance = 4;
		return { shape, glowIntensity: 0, beamIntensity: 60 };
	}

	it("counts a body as lit by its brightest part, though the torch misses its middle", () => {
		const torch = lowBeam();
		const tall = { bottom: -0.1, top: 1.9, side: 0.1 };

		const onMiddle = torchBrightness(torch, 3, (tall.bottom + tall.top) / 2, 0, lightSample());
		const onBody = torchOnBody(torch, 3, 0, 0, 1, tall, lightSample());

		expect(onMiddle).toBe(0);
		expect(onBody).toBeGreaterThan(50);
	});

	it("counts a body as wholly lit only by its dimmest part", () => {
		const torch = lowBeam();
		const tall = { bottom: -0.1, top: 1.9, side: 0.1 };

		const brightest = torchOnBody(torch, 3, 0, 0, 1, tall, lightSample());
		const dimmest = torchOnWholeBody(torch, 3, 0, 0, 1, tall, lightSample());

		expect(brightest).toBeGreaterThan(50);
		expect(dimmest).toBe(0);
	});

	it("measures a body not yet measured from its model at its middle alone", () => {
		const torch = lowBeam();

		expect(torchOnBody(torch, 3, -bodyCentre, 0, 1, pointBody, lightSample())).toBe(torchBrightness(torch, 3, 0, 0, lightSample()));
	});
});
