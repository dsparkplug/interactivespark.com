import { MeshStandardNodeMaterial } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { lightBuilder, nodesForLight, sharingMaterial, usesNode } from "../../test/lightNodes";
import { ShapedLight } from "./ShapedLight";
import { registerShapedLight, ShapedLightNode } from "./ShapedLightNode";
import { SparkField } from "./SparkField";

describe("ShapedLightNode", () => {
	it("is the node three finds for the shaped light once registered", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		registerShapedLight();

		const nodes = nodesForLight(new ShapedLight(new SparkField()));

		expect(nodes).toHaveLength(1);
		expect(nodes[0]).toBeInstanceOf(ShapedLightNode);
		expect(warn).not.toHaveBeenCalled();
	});

	it("scales the torch by a material's share of it, and lights a material without one by the whole torch", () => {
		const node = new ShapedLightNode(new ShapedLight(new SparkField()));
		const { material, share } = sharingMaterial();

		const whole = node.setupDirect(lightBuilder(new MeshStandardNodeMaterial()));
		const part = node.setupDirect(lightBuilder(material));

		expect(whole?.lightDirection).toBeDefined();
		expect(usesNode(whole?.lightColor, share)).toBe(false);
		expect(usesNode(part?.lightColor, share)).toBe(true);
	});

	it("gives no light without a spark field", () => {
		const node = new ShapedLightNode(new ShapedLight());

		expect(node.setupDirect(lightBuilder())).toBeUndefined();
	});
});
