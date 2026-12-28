import { describe, expect, it } from "vitest";
import { createRidgeGeometry } from "./backdropGeometry";

describe("createRidgeGeometry", () => {
	it.each([3, 42, 99999])("closes the skyline on itself for seed %i, so the first and last columns stand equally high", (seed) => {
		const geometry = createRidgeGeometry({ seed, radius: 400, height: 30, escarpment: 40 });
		const position = geometry.getAttribute("position");

		const first = position.getY(1);
		const last = position.getY(position.count - 1);

		expect(last).toBeCloseTo(first, 4);
	});
});
