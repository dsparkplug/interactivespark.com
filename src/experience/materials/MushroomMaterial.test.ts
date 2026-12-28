import { Color } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { MushroomMaterial } from "./MushroomMaterial";
import { SparkField } from "./SparkField";

describe("MushroomMaterial", () => {
	it("scales its texture by the brightness from the configuration", () => {
		const config = withConfig({ mushrooms: { brightness: 0.6 } });
		const material = new MushroomMaterial(null, new SparkField().mushroomTorchShare);

		material.sync(config);

		expect(material.color.equals(new Color(0.6, 0.6, 0.6))).toBe(true);
	});

	it("takes the share of the torch it is given", () => {
		const field = new SparkField();

		const material = new MushroomMaterial(null, field.mushroomTorchShare);

		expect(material.torchShare).toBe(field.mushroomTorchShare);
	});
});
