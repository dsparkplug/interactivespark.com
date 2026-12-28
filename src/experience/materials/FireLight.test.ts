import { MeshStandardNodeMaterial } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { lightBuilder, nodesForLight, sharingMaterial, usesNode } from "../../test/lightNodes";
import { Simulation } from "../simulation/Simulation";
import { FireLight, FireLightNode, registerFireLight } from "./FireLight";
import { SparkField } from "./SparkField";

describe("FireLightNode", () => {
	it("is the node three finds for the fire light once registered", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		registerFireLight();

		const nodes = nodesForLight(new FireLight(new SparkField()));

		expect(nodes).toHaveLength(1);
		expect(nodes[0]).toBeInstanceOf(FireLightNode);
		expect(warn).not.toHaveBeenCalled();
	});

	it("lights by the fire's colour, scaled by a material's share of the torch", () => {
		const field = new SparkField();
		const node = new FireLightNode(new FireLight(field));
		const { material, share } = sharingMaterial();

		const whole = node.setupDirect(lightBuilder(new MeshStandardNodeMaterial()));
		const part = node.setupDirect(lightBuilder(material));

		expect(usesNode(whole?.lightColor, field.fireColour)).toBe(true);
		expect(usesNode(whole?.lightColor, field.fireReach)).toBe(true);
		expect(usesNode(whole?.lightColor, share)).toBe(false);
		expect(usesNode(part?.lightColor, share)).toBe(true);
	});

	it("gives no light without a spark field", () => {
		const node = new FireLightNode(new FireLight());

		expect(node.setupDirect(lightBuilder())).toBeUndefined();
	});
});

describe("SparkField fire", () => {
	it("is put out by each frame's update, so a fire burns only while something keeps lighting it", () => {
		const field = new SparkField();
		const config = withConfig(noPlants);
		const simulation = new Simulation(1, () => config);
		field.fireColour.value.setScalar(3);

		field.update(simulation, config, 1 / 60);

		expect(field.fireColour.value.toArray()).toEqual([0, 0, 0]);
	});
});
