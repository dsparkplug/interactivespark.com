import { describe, expect, it } from "vitest";
import { slowTestTimeout } from "../../test/timeouts";
import { drawScribbles, scribbleChannels, scribbleColumns, scribbleRows, tileGroupSizes } from "./scribbleTexture";

const tileSize = 128;
const widths = { early: 0.6, doubled: 2 };

function draw(seed: number): Uint8Array {
	const drawing = drawScribbles(seed, tileSize, widths);
	for (;;) {
		const result = drawing.next();
		if (result.done)
			return result.value;
	}
}

describe("drawScribbles", () => {
	const bytes = draw(7);
	const width = tileSize * scribbleColumns;
	const distanceAt = (x: number, y: number): number => bytes[(y * width + x) * scribbleChannels] ?? -1;
	const coverAt = (x: number, y: number): number => bytes[(y * width + x) * scribbleChannels + 1] ?? -1;

	it("fills a texture of two channels with every tile", () => {
		expect(bytes).toHaveLength(width * tileSize * scribbleRows * scribbleChannels);
		for (let tile = 0; tile < scribbleColumns * scribbleRows; tile++) {
			let covered = 0;
			for (let y = 0; y < tileSize; y++) {
				for (let x = 0; x < tileSize; x++)
					covered += coverAt((tile % scribbleColumns) * tileSize + x, Math.floor(tile / scribbleColumns) * tileSize + y);
			}

			expect(covered).toBeGreaterThan(0);
		}
	});

	it("leaves the edge of every tile bare, so that tiles never run into one another", () => {
		for (let y = 0; y < tileSize * scribbleRows; y++) {
			for (let column = 0; column < scribbleColumns; column++) {
				expect(coverAt(column * tileSize, y)).toBe(0);
				expect(coverAt((column + 1) * tileSize - 1, y)).toBe(0);
			}
		}
		for (let x = 0; x < width; x++) {
			for (let row = 0; row < scribbleRows; row++) {
				expect(coverAt(x, row * tileSize)).toBe(0);
				expect(coverAt(x, (row + 1) * tileSize - 1)).toBe(0);
			}
		}
	});

	it("covers the texels whose middles are inside a track, and half covers those on its edge", () => {
		for (let y = 0; y < tileSize * scribbleRows; y += 3) {
			for (let x = 0; x < width; x++) {
				// Both channels are rounded, so a middle within a step of the edge could be on either side of it.
				if (distanceAt(x, y) > 130)
					expect(coverAt(x, y)).toBeGreaterThan(127);
				else if (distanceAt(x, y) < 125)
					expect(coverAt(x, y)).toBeLessThan(128);
			}
		}
	}, slowTestTimeout);

	it("draws even the thinnest track without breaks where a texel is wider than it", () => {
		const covered = Array.from({ length: tileSize * scribbleRows * width }, (_, i) => bytes[i * scribbleChannels + 1] ?? 0)
			.filter((cover) => cover > 127).length;

		// A track 0.6 mm wide would cover almost no middles of texels 1.4 mm wide.
		expect(covered).toBeGreaterThan(5000);
	});

	it("depends only on its seed", () => {
		expect(draw(7)).toEqual(bytes);
		expect(draw(8)).not.toEqual(bytes);
	});

	it("works in many short steps", () => {
		expect([...drawScribbles(7, tileSize, widths)].length).toBeGreaterThan(100);
	});
});

describe("tileGroupSizes", () => {
	it("keeps one size for each tile", () => {
		const sizes = Array.from({ length: scribbleColumns * scribbleRows }, (_, tile) => tile + 1);

		expect(tileGroupSizes(sizes)).toBe(sizes);
	});

	it("refuses a size for a tile the texture does not have", () => {
		const tiles = scribbleColumns * scribbleRows;
		const sizes = Array.from({ length: tiles + 1 }, () => 1);

		expect(() => tileGroupSizes(sizes))
			.toThrow(`The scribble texture has ${tiles} tiles, so it needs ${tiles} group sizes, but it has ${tiles + 1}.`);
	});
});
