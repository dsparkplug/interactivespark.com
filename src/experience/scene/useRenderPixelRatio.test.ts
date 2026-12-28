import { describe, expect, it } from "vitest";
import { renderPixelRatio } from "./useRenderPixelRatio";

describe("renderPixelRatio", () => {
	it("caps a dense screen at the quality level's largest ratio", () => {
		expect(renderPixelRatio(3, 2, 1)).toBe(2);
	});

	it("draws at least one pixel per screen pixel when the browser is zoomed out", () => {
		expect(renderPixelRatio(0.5, 2, 1)).toBe(1);
	});

	it("scales the capped ratio by the render scale", () => {
		expect(renderPixelRatio(1.5, 2, 0.75)).toBeCloseTo(1.125, 9);
	});
});
