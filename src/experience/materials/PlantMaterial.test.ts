import { Texture } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import presets from "../config/presets.json";
import { imageHalfWidth } from "../procedural/plantForms";
import { PlantImage } from "../types/Assets";
import { packPlantImage, PlantMaterial } from "./PlantMaterial";
import { SparkField } from "./SparkField";

function materialFor(overrides: unknown): PlantMaterial {
	const material = new PlantMaterial(new Texture(), new SparkField());
	material.sync(withConfig(overrides));
	return material;
}

describe("PlantMaterial", () => {
	it("takes the grass's wind in full when motion is not reduced", () => {
		const material = materialFor({ grass: { windStrength: 0.1, windSpeed: 2 }, accessibility: { motionScale: 1 } });

		expect(material.windStrength.value).toBeCloseTo(0.1);
		expect(material.windSpeed.value).toBeCloseTo(2);
	});

	it("moves more slowly as well as less far under reduced motion", () => {
		const full = materialFor({});
		const reduced = materialFor(presets.reducedMotion);

		for (const name of ["windStrength", "windSpeed"] as const)
			expect(reduced[name].value / full[name].value).toBeCloseTo(presets.reducedMotion.accessibility.motionScale);
	});

	it("takes its share of the torch and never lights itself", () => {
		const field = new SparkField();
		const material = new PlantMaterial(new Texture(), field);

		expect(material.torchShare).toBe(field.plantTorchShare);
		expect(material.emissiveNode).toBeNull();
		expect(material.emissive.getHex()).toBe(0);
	});
});

describe("packPlantImage", () => {
	it("keeps each image's cell and the width of the part that shows apart", () => {
		for (const [index, image] of Object.values(PlantImage).entries()) {
			const packed = Math.fround(packPlantImage(image, imageHalfWidth(image)));

			expect(Math.floor(packed)).toBe(index);
			expect(packed - index).toBeCloseTo(imageHalfWidth(image), 5);
		}
	});
});
