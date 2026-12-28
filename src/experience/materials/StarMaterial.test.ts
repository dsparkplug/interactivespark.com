import { Color } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { SparkField } from "./SparkField";
import { StarMaterial } from "./StarMaterial";

describe("StarMaterial", () => {
	it("takes its colour and twinkle speed from the configuration", () => {
		const config = withConfig({ palette: { star: "#ffeedd" }, backdrop: { starTwinkleSpeed: 2.5 } });
		const material = new StarMaterial(new Float32Array(4), new SparkField());

		material.sync(config);

		expect(material.colour.value.equals(new Color("#ffeedd"))).toBe(true);
		expect(material.twinkleSpeed.value).toBe(2.5);
	});
});
