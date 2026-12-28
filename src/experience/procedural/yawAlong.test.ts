import { Object3D, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { yawAlong } from "./yawAlong";

describe("yawAlong", () => {
	it("is zero along +X", () => {
		expect(yawAlong(2, 0)).toBeCloseTo(0, 12);
	});

	it("turns an object's local +X to point along the direction", () => {
		const object = new Object3D();

		object.rotation.y = yawAlong(-1, 1);
		object.updateMatrixWorld();
		const along = new Vector3(1, 0, 0).transformDirection(object.matrixWorld);

		expect(along.x).toBeCloseTo(-Math.SQRT1_2, 10);
		expect(along.z).toBeCloseTo(Math.SQRT1_2, 10);
	});
});
