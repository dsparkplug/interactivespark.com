import { Color } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { SparkField } from "./SparkField";
import { StumpTopMaterial } from "./StumpTopMaterial";

describe("StumpTopMaterial", () => {
	it("takes its wood colour from the configuration and the share of the torch it is given", () => {
		const field = new SparkField();
		const material = new StumpTopMaterial(field.treeTorchShare);

		material.sync(withConfig({ palette: { stumpTop: "#102030" } }));

		expect(material.woodColour.value.equals(new Color("#102030"))).toBe(true);
		expect(material.torchShare).toBe(field.treeTorchShare);
	});
});
