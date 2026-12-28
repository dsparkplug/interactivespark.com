import { Color } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { FungusMaterial } from "./FungusMaterial";
import { FungusPoolMaterial } from "./FungusPoolMaterial";
import { SparkField } from "./SparkField";

function fungusMaterial(field: SparkField): FungusMaterial {
	return new FungusMaterial(field, field.fungusTorchShare);
}

describe("FungusMaterial", () => {
	it("takes its colours, glow and breathing from the configuration", () => {
		const config = withConfig({
			palette: { fungusCap: "#102030", fungusCapCentre: "#405060", fungusGills: "#708090" },
			ambient: {
				fungusCapGlow: 0.3,
				fungusDeepColour: "#123456",
				fungusGlowVariation: 0.7,
				fungusBreathingSpeed: 1.7,
				fungusBreathingDepth: 0.4,
				fungusTorchFade: 0.6,
			},
		});
		const material = fungusMaterial(new SparkField());

		material.sync(config);

		expect(material.capColour.value.equals(new Color("#102030"))).toBe(true);
		expect(material.centreColour.value.equals(new Color("#405060"))).toBe(true);
		expect(material.gillColour.value.equals(new Color("#708090"))).toBe(true);
		expect(material.capGlow.value).toBe(0.3);
		expect(material.deepColour.value.equals(new Color("#123456"))).toBe(true);
		expect(material.variation.value).toBe(0.7);
		expect(material.breathingSpeed.value).toBe(1.7);
		expect(material.breathingDepth.value).toBe(0.4);
		expect(material.torchFade.value).toBe(0.6);
	});

	it("takes the share of the torch it is given", () => {
		const field = new SparkField();

		const material = new FungusMaterial(field, field.fungusTorchShare);

		expect(material.torchShare).toBe(field.fungusTorchShare);
	});
});

describe("FungusPoolMaterial", () => {
	it("takes its brightness from the configuration", () => {
		const config = withConfig({ ambient: { fungusPoolIntensity: 0.04 } });
		const material = new FungusPoolMaterial(fungusMaterial(new SparkField()));

		material.sync(config);

		expect(material.intensity.value).toBe(0.04);
	});
});
