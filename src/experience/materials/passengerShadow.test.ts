import { positionWorld } from "three/tsl";
import { Matrix4, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { evaluateFloat } from "../../test/evaluateNode";
import { createPassengerShape, type PassengerShape, posePassenger } from "../discoveries/shadowPassenger";
import { innerRadius } from "../discoveries/shelterLayout";
import { vec3 } from "../shared/vec3";
import { PassengerShadow } from "./passengerShadow";
import { SparkField } from "./SparkField";

const settings = withConfig({ discoveries: { shadow: { softness: 0.1, darkness: 0.8 } } }).discoveries.shadow;
// In front of the opening, which faces +X.
const torch = new Vector3(4, 1.6, 0);
const shelterStandsAtOrigin = new Matrix4();

function seated(seat = 0): PassengerShape {
	const shape = createPassengerShape();
	posePassenger(shape, seat, 0, 0);
	return shape;
}

function lightAt(point: Vector3, light: Vector3, shape: PassengerShape, softness = settings.softness, world = shelterStandsAtOrigin): number {
	const field = new SparkField();
	field.beamOrigin.value.copy(light);
	const shadow = new PassengerShadow(field, shape);
	shadow.update(shape, world, { ...settings, softness });
	return evaluateFloat(shadow.light, new Map([[positionWorld, point.toArray()]]));
}

// The point on the back wall that the middle of the passenger's head hides from a light.
function wallBehindHead(shape: PassengerShape, light: Vector3): Vector3 {
	const { x, y, z } = shape.capsules[shape.capsules.length - 3]?.a ?? vec3();
	const head = new Vector3(x, y, z);
	return head.clone().addScaledVector(head.clone().sub(light), (x + innerRadius) / (light.x - x));
}

const farAway = { centre: vec3(0, -100, 0), radius: 0.01 };

describe("PassengerShadow", () => {
	it("darkens the wall behind the passenger's head as seen from the torch", () => {
		const shape = seated();

		expect(lightAt(wallBehindHead(shape, torch), torch, shape)).toBeCloseTo(1 - settings.darkness, 2);
	});

	it("is cast from the torch, which can be held above the spark", () => {
		const head = vec3(-0.5, 1.3, 0);
		const shape = { capsules: [{ a: head, b: head, radius: 0.1 }], brim: farAway };
		const field = new SparkField();
		field.sparkPosition.value.set(3, 1.3, 0);
		field.beamOrigin.value.set(3, 5, 0);
		const shadow = new PassengerShadow(field, shape);
		shadow.update(shape, shelterStandsAtOrigin, settings);
		const at = (point: Vector3): number => evaluateFloat(shadow.light, new Map([[positionWorld, point.toArray()]]));
		const behind = (light: Vector3): Vector3 => new Vector3(-0.5, 1.3, 0).lerp(light, -0.15);

		expect(at(behind(field.beamOrigin.value))).toBeCloseTo(1 - settings.darkness, 2);
		expect(at(behind(field.sparkPosition.value))).toBeGreaterThan(0.99);
	});

	it("leaves the wall beside the passenger lit", () => {
		const beside = new Vector3(-innerRadius * Math.cos(0.9), 1.4, innerRadius * Math.sin(0.9));

		expect(lightAt(beside, torch, seated())).toBeCloseTo(1, 6);
	});

	it("moves with the passenger along the bench", () => {
		const behind = wallBehindHead(seated(), torch);

		expect(lightAt(behind, torch, seated(0.45))).toBeGreaterThan(0.99);
	});

	it("turns and moves with the shelter", () => {
		const shape = seated();
		const world = new Matrix4().makeRotationY(1.2).setPosition(20, 3, -40);
		const behind = wallBehindHead(shape, torch).applyMatrix4(world);
		const light = torch.clone().applyMatrix4(world);

		expect(lightAt(behind, light, shape, settings.softness, world)).toBeCloseTo(1 - settings.darkness, 2);
	});

	it("softens its edge more the further the shape is from the surface", () => {
		const shape = { capsules: [{ a: vec3(0, 1, 0), b: vec3(0, 1, 0), radius: 0.1 }], brim: farAway };
		const light = new Vector3(0, 1, 5);
		// Each line to the light passes 0.13 m from the shape's middle, just outside it.
		const passingBy = (depth: number): number => lightAt(new Vector3((0.13 * (5 + depth)) / 5, 1, -depth), light, shape, 0.2);

		expect(passingBy(0.1)).toBeCloseTo(1, 6);
		expect(passingBy(5)).toBeLessThan(0.95);
	});

	it("is cast by a level brim only where the line to the light crosses it", () => {
		const shape = { capsules: [], brim: { centre: vec3(0, 1, 0), radius: 0.2 } };

		expect(lightAt(new Vector3(0, 0, 0), new Vector3(0, 2, 0), shape, 0)).toBeCloseTo(1 - settings.darkness, 6);
		expect(lightAt(new Vector3(0, 0, 0), new Vector3(0, 0.5, 0), shape, 0)).toBe(1);
		expect(lightAt(new Vector3(1, 0, 0), new Vector3(1, 2, 0), shape, 0)).toBe(1);
	});
});
