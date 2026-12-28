import { describe, expect, it } from "vitest";
import { checkAtlasRoom, squareSize, visiblePlant } from "./plantAtlasChecks.ts";
import { createImage, visibleBounds } from "./plantImages.ts";

const cutoff = 0.45;

describe("A plant's source image", () => {
	it("gives its size when it is square", () => {
		expect(squareSize("bracken.png", 1024, 1024)).toBe(1024);
	});

	it("is refused, by its file name, when it is not square", () => {
		expect(() => squareSize("assets-source/images/plants/bracken.png", 1024, 768))
			.toThrow("The plant image assets-source/images/plants/bracken.png is 1024 by 768 pixels, but it must be square.");
	});
});

describe("A plant's cell", () => {
	it("keeps the bounds of what is visible in it", () => {
		const bounds = { left: 0.2, top: 0.1, right: 0.8, bottom: 1 };

		expect(visiblePlant("bracken", bounds, cutoff)).toBe(bounds);
	});

	it("is refused, by the plant's name, when nothing in it is visible", () => {
		const empty = visibleBounds(createImage(8, 8), cutoff);

		expect(() => visiblePlant("bracken", empty, cutoff)).toThrow("Nothing in the plant image bracken is visible at the cut-off of 0.45.");
	});
});

describe("The plant atlas's room", () => {
	it("is enough when every cell is filled", () => {
		expect(() => checkAtlasRoom(12, 4, 3)).not.toThrow();
	});

	it("is too little for one plant more than it has cells, and the message says how many it holds", () => {
		expect(() => checkAtlasRoom(13, 4, 3))
			.toThrow("The plant atlas has 4 columns and 3 rows, so it holds at most 12 plants, but there are 13.");
	});
});
