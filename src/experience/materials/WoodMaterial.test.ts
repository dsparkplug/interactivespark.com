import { describe, expect, it } from "vitest";
import { SparkField } from "./SparkField";
import { WoodMaterial } from "./WoodMaterial";

describe("WoodMaterial", () => {
	it("takes the share of the torch it is given", () => {
		const field = new SparkField();

		const material = new WoodMaterial("timber", 0.9, 0.1, field.markerPostTorchShare);

		expect(material.torchShare).toBe(field.markerPostTorchShare);
	});

	it("takes the full torch when given no share", () => {
		const material = new WoodMaterial("root", 0.9, 1);

		expect(material.torchShare).toBeUndefined();
	});
});
