import { vec3 } from "three/tsl";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { evaluateNode } from "../../test/evaluateNode";
import { SignMaterial, turnedTowards } from "./SignMaterial";
import { SparkField } from "./SparkField";

describe("SignMaterial", () => {
	it("takes its roughness from the configuration", () => {
		const config = withConfig({ singletrack: { markerRoughness: 0.7 } });
		const material = new SignMaterial(new SparkField());

		material.sync(config);

		expect(material.roughness).toBe(0.7);
	});

	it("takes the marker's share of the torch", () => {
		const field = new SparkField();
		const material = new SignMaterial(field);

		expect(material.torchShare).toBe(field.markerTorchShare);
	});

	it.each([
		["towards", [0.48, 0.6, 0.64]],
		["away from", [-0.48, -0.6, -0.64]],
	] as const)("shades a face turned %s the spark as if it faced the spark, so a passed marker is not a black slab", (_, [x, y, z]) => {
		const toSpark = vec3(0, 0, 5);

		expect(evaluateNode(turnedTowards(vec3(x, y, z), toSpark))).toEqual([0.48, 0.6, 0.64]);
	});
});
