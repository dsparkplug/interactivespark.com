import { describe, expect, it } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import presets from "../config/presets.json";
import { Simulation } from "../simulation/Simulation";
import { SparkField } from "./SparkField";

function updatedField(overrides: object): SparkField {
	const config = withConfig({ ...noPlants, ...overrides });
	const field = new SparkField();
	field.update(new Simulation(1, () => config), config, 1 / 60);
	return field;
}

describe("SparkField sway", () => {
	it("moves trees less far under reduced motion, and native plants more slowly as well", () => {
		const { motionScale } = presets.reducedMotion.accessibility;
		const full = updatedField({});
		const reduced = updatedField({ accessibility: { motionScale } });

		expect(full.plantSway.value).toBe(1);
		for (const name of ["treeSway", "plantSway", "plantSwaySpeed"] as const)
			expect(reduced[name].value / full[name].value).toBeCloseTo(motionScale);
	});
});
