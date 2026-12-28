import { Sprite } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { SparkField } from "../materials/SparkField";
import { BackdropVisual } from "./BackdropVisual";

const options = { seed: 3, starCapacity: 40, ridgeLayers: 2, ridgeHeight: 20, escarpmentHeight: 10 };

describe("BackdropVisual", () => {
	it("draws the stars with a geometry of their own and disposes it, which frees their buffer", () => {
		const backdrop = new BackdropVisual(options, new SparkField());
		const stars = backdrop.group.children.find((child) => child instanceof Sprite && child.count === options.starCapacity);
		const shared = new Sprite().geometry;
		if (!(stars instanceof Sprite))
			throw new Error("Expected the stars to be a sprite.");

		const disposed = vi.fn();
		stars.geometry.addEventListener("dispose", disposed);
		backdrop.dispose();

		expect(stars.geometry).not.toBe(shared);
		expect(disposed).toHaveBeenCalled();
	});
});
