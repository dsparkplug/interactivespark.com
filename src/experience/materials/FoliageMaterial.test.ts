import { Texture } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { CardAnchor } from "../types/CardAnchor";
import { FoliageMaterial, type FoliageStyle } from "./FoliageMaterial";
import { SparkField } from "./SparkField";

const config = withConfig({
	grass: { windStrength: 0.1, windSpeed: 2 },
	trees: { leafFlutter: 0.5, leafFlutterSpeed: 0.25 },
	accessibility: { motionScale: 1 },
});

describe("FoliageMaterial", () => {
	it("takes the grass wind in full when its style gives no shares", () => {
		const style: FoliageStyle = { tint: "grass", anchor: CardAnchor.Base };
		const material = new FoliageMaterial(new Texture(), new SparkField(), style);

		material.sync(config);

		expect(material.windStrength.value).toBeCloseTo(0.1);
		expect(material.windSpeed.value).toBeCloseTo(2);
	});

	it("scales the grass wind by the shares its style reads from the configuration", () => {
		const style: FoliageStyle = {
			tint: "foliage",
			anchor: CardAnchor.Top,
			windStrength: (current) => current.trees.leafFlutter,
			windSpeed: (current) => current.trees.leafFlutterSpeed,
		};
		const material = new FoliageMaterial(new Texture(), new SparkField(), style);

		material.sync(config);

		expect(material.windStrength.value).toBeCloseTo(0.05);
		expect(material.windSpeed.value).toBeCloseTo(0.5);
	});
});
