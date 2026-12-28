import { describe, expect, it } from "vitest";
import {
	addCover,
	cleanAlpha,
	clearAbove,
	clearBelow,
	coverage,
	createImage,
	flipVertically,
	fromBytes,
	keepCoverage,
	type KeyOptions,
	limitBrightness,
	padCell,
	pieceSizes,
	type PlantImage,
	removeMagenta,
	removePink,
	shrinkTo,
	spreadColours,
	thickenThinParts,
	toBytes,
	visibleBounds,
} from "./plantImages.ts";

type Colour = readonly [r: number, g: number, b: number, a?: number];

const cutoff = 0.45;
const magenta: Colour = [1, 0, 1];
const leaf: Colour = [0.45, 0.55, 0.4];
const yellow: Colour = [0.95, 0.75, 0.05];
const bud: Colour = [0.62, 0.6, 0.2];
const keyed: KeyOptions = { blue: 0.82, red: 1.3, yellowest: 1.15, leafYellow: 0.35, clear: 0.2, solid: 0.65 };

function paint(size: number, colourAt: (x: number, y: number) => Colour): PlantImage {
	const image = createImage(size, size);
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			const [r, g, b, a = 1] = colourAt(x, y);
			image.data.set([r, g, b, a], (y * size + x) * 4);
		}
	}
	return image;
}

function over(colour: Colour, cover: number): Colour {
	return [
		colour[0] * cover + magenta[0] * (1 - cover),
		colour[1] * cover + magenta[1] * (1 - cover),
		colour[2] * cover + magenta[2] * (1 - cover),
	];
}

function pixel(image: PlantImage, x: number, y: number): { r: number; g: number; b: number; a: number } {
	const at = (y * image.width + x) * 4;
	return { r: image.data[at] ?? 0, g: image.data[at + 1] ?? 0, b: image.data[at + 2] ?? 0, a: image.data[at + 3] ?? 0 };
}

function inDisc(x: number, y: number, centreX: number, centreY: number, radius: number): boolean {
	return Math.hypot(x - centreX, y - centreY) <= radius;
}

describe("removeMagenta", () => {
	it("clears the background and keeps a leaf solid in its own colour", () => {
		const image = paint(40, (x) => x < 20 ? magenta : leaf);

		const cleaned = removeMagenta(image, keyed);

		expect(pixel(cleaned, 5, 20).a).toBe(0);
		expect(pixel(cleaned, 35, 20)).toMatchObject({ a: 1 });
		expect(pixel(cleaned, 35, 20).g).toBeCloseTo(leaf[1], 2);
		expect(pixel(cleaned, 35, 20).b).toBeCloseTo(leaf[2], 2);
	});

	it("takes the magenta out of a leaf it has bled into", () => {
		const image = paint(40, () => over(leaf, 0.8));

		const { r, g, b, a } = pixel(removeMagenta(image, keyed), 20, 20);

		expect(a).toBe(1);
		expect(g).toBeGreaterThan(r);
		expect(g).toBeGreaterThan(b);
	});

	it("keeps a flower yellow to its edge", () => {
		const image = paint(60, (x, y) => {
			if (inDisc(x, y, 30, 30, 12))
				return yellow;
			return inDisc(x, y, 30, 30, 14) ? over(yellow, 0.6) : magenta;
		});

		const { r, g, b, a } = pixel(removeMagenta(image, keyed), 43, 30);

		expect(a).toBeGreaterThan(cutoff);
		expect(g).toBeGreaterThan(r * 0.7);
		expect(b).toBeLessThan(g * 0.3);
	});

	it("keeps a small bud beside a flower yellow rather than grey", () => {
		const image = paint(100, (x, y) => {
			if (inDisc(x, y, 30, 50, 12))
				return yellow;
			return inDisc(x, y, 70, 50, 4) ? bud : magenta;
		});

		const { r, g, b } = pixel(removeMagenta(image, keyed), 70, 50);

		expect(r).toBeGreaterThan(g * 0.8);
		expect(b).toBeLessThan(g * 0.6);
	});

	it("does not turn a small yellow fleck on a leaf into a yellow speck", () => {
		const image = paint(60, (x, y) => inDisc(x, y, 30, 30, 2) ? yellow : leaf);

		const { r, g } = pixel(removeMagenta(image, keyed), 30, 30);

		expect(r).toBeLessThanOrEqual(g);
	});
});

describe("Cleaning a transparent image", () => {
	it("clears the faintest pixels, fills in the nearly solid ones and keeps the ones between", () => {
		const image = paint(3, (x) => [0.5, 0.5, 0.5, [0.03, 0.5, 0.99][x]]);

		const cleaned = cleanAlpha(image, 0.1, 0.9);

		expect(pixel(cleaned, 0, 0).a).toBe(0);
		expect(pixel(cleaned, 1, 0).a).toBeCloseTo(0.5);
		expect(pixel(cleaned, 2, 0).a).toBe(1);
	});

	it("refuses a clear and solid cover that are the same", () => {
		const image = paint(2, () => [0.5, 0.5, 0.5, 0.5]);

		expect(() => cleanAlpha(image, 0.5, 0.5)).toThrow("A ramp needs two different ends, but both are 0.5.");
	});

	it("turns a pink twig grey-brown and leaves a green branchlet alone", () => {
		const image = paint(2, (x) => x === 0 ? [0.6, 0.45, 0.5] : [0.4, 0.45, 0.35]);

		const cleaned = removePink(image, 0.8, 1.22);

		const twig = pixel(cleaned, 0, 0);
		expect(twig.b).toBeLessThan(twig.g);
		expect(twig.r).toBeLessThanOrEqual(twig.g * 1.22 + 1e-6);
		expect(pixel(cleaned, 1, 0).r).toBeCloseTo(0.4);
	});
});

describe("limitBrightness", () => {
	it("lowers white petals to the limit, keeps their shading and leaves darker parts alone", () => {
		const image = paint(3, (x) => [[1, 1, 1], [0.8, 0.8, 0.8], [0.3, 0.4, 0.2]][x] as unknown as Colour);

		const limited = limitBrightness(image, 0.55, 0.8);

		expect(pixel(limited, 0, 0).r).toBeCloseTo(0.8);
		expect(pixel(limited, 1, 0).r).toBeLessThan(0.75);
		expect(pixel(limited, 1, 0).r).toBeGreaterThan(0.55);
		expect(pixel(limited, 2, 0).g).toBeCloseTo(0.4);
	});
});

describe("spreadColours", () => {
	it("gives a clear pixel the colour of the nearest solid one, without changing its alpha", () => {
		const image = paint(20, (x) => {
			if (x === 0)
				return [1, 0, 0];
			return x === 19 ? [0, 0, 1] : [1, 0, 1, 0];
		});

		const spread = spreadColours(image, 0.9);

		expect(pixel(spread, 4, 10)).toEqual({ r: 1, g: 0, b: 0, a: 0 });
		expect(pixel(spread, 15, 10)).toEqual({ r: 0, g: 0, b: 1, a: 0 });
	});
});

describe("thickenThinParts", () => {
	const stemAndLeaf = paint(60, (x, y) => {
		const stem = x === 15;
		const wideLeaf = x >= 35 && x < 55 && y >= 10 && y < 50;
		return [0.3, 0.4, 0.2, stem || wideLeaf ? 1 : 0];
	});

	it("widens a thin stem but not a wide leaf", () => {
		const thickened = thickenThinParts(stemAndLeaf, cutoff, { opening: 4, growth: 2 });

		expect(pixel(thickened, 13, 30).a).toBe(1);
		expect(pixel(thickened, 17, 30).a).toBe(1);
		expect(pixel(thickened, 33, 30).a).toBe(0);
		expect(pixel(thickened, 56, 30).a).toBe(0);
	});

	it("widens only the chosen part of the image", () => {
		const thickened = thickenThinParts(stemAndLeaf, cutoff, { opening: 4, growth: 2, where: (_x, y) => y < 0.5 });

		expect(pixel(thickened, 13, 10).a).toBe(1);
		expect(pixel(thickened, 13, 50).a).toBe(0);
	});

	it("keeps a stem whole when it is shrunk, where it would otherwise disappear", () => {
		const stem = paint(64, (x) => [0.3, 0.4, 0.2, x === 30 ? 1 : 0]);

		const thickened = thickenThinParts(stem, cutoff, { opening: 4, growth: 3 });

		expect(pieceSizes(shrinkTo(stem, 8, 8), cutoff)).toEqual([]);
		expect(pieceSizes(shrinkTo(thickened, 8, 8), cutoff)).toHaveLength(1);
	});
});

describe("Shrinking", () => {
	it("does not mix in the colour of clear pixels", () => {
		const image = paint(8, (x) => x % 2 === 0 ? [0.2, 0.6, 0.2, 1] : [1, 0, 1, 0]);

		const { r, g, b, a } = pixel(shrinkTo(image, 4, 4), 2, 2);

		expect(a).toBeCloseTo(0.5);
		expect(r).toBeCloseTo(0.2, 4);
		expect(g).toBeCloseTo(0.6, 4);
		expect(b).toBeCloseTo(0.2, 4);
	});

	it("shrinks by amounts that are not whole numbers without losing any of the image", () => {
		const image = paint(32, (x, y) => [0.5, 0.5, 0.5, inDisc(x, y, 16, 16, 10) ? 1 : 0]);
		const sum = (shrunk: PlantImage): number => shrunk.data.filter((_, i) => i % 4 === 3).reduce((total, a) => total + a, 0);

		const shrunk = shrinkTo(image, 15, 15);

		expect(sum(shrunk) / (15 * 15)).toBeCloseTo(sum(image) / (32 * 32), 3);
	});

	it("keeps the cover at the cut-off", () => {
		const image = paint(64, (x) => [0.5, 0.5, 0.5, x % 4 === 0 ? 1 : 0]);
		const shrunk = shrinkTo(image, 16, 16);
		const uneven = { ...shrunk, data: shrunk.data.map((value, i) => i % 4 === 3 ? value * (1 + (i % 16) / 32) : value) };

		const kept = keepCoverage(uneven, cutoff, 0.25);

		expect(coverage(uneven, cutoff)).toBe(0);
		expect(coverage(kept, cutoff)).toBeCloseTo(0.25, 2);
	});
});

describe("flipVertically", () => {
	it("turns an image upside down without mirroring it", () => {
		const flipped = flipVertically(paint(3, (x, y) => [x / 4, y / 4, 0]));

		expect(pixel(flipped, 1, 0)).toEqual({ r: 0.25, g: 0.5, b: 0, a: 1 });
		expect(pixel(flipped, 2, 2)).toEqual({ r: 0.5, g: 0, b: 0, a: 1 });
	});
});

describe("Cells", () => {
	it("get a clear margin that carries on their colours", () => {
		const padded = padCell(paint(4, () => [0.2, 0.5, 0.1]), 2);

		expect(padded.width).toBe(8);
		expect(pixel(padded, 0, 4).a).toBe(0);
		expect(pixel(padded, 0, 4).g).toBeCloseTo(0.5);
		expect(pixel(padded, 2, 2).a).toBe(1);
	});

	it("report the part of the image that shows", () => {
		const image = paint(10, (x, y) => [0, 0, 0, x >= 2 && x < 7 && y >= 4 ? 1 : 0.2]);

		expect(visibleBounds(image, cutoff)).toEqual({ left: 0.2, top: 0.4, right: 0.7, bottom: 1 });
	});

	it("can be cleared above a line that slopes", () => {
		const cleared = clearAbove(paint(10, () => [0, 0, 0]), [[0, 0], [1, 1]]);

		expect(pixel(cleared, 8, 1).a).toBe(0);
		expect(pixel(cleared, 1, 8).a).toBe(1);
	});

	it("can be cleared below a line that slopes", () => {
		const cleared = clearBelow(paint(10, () => [0, 0, 0]), [[0, 0], [1, 1]]);

		expect(pixel(cleared, 8, 1).a).toBe(1);
		expect(pixel(cleared, 1, 8).a).toBe(0);
	});

	it("take on another image's cover while keeping their own colours", () => {
		const base = paint(2, (x) => [0.2, 0.5, 0.1, x === 0 ? 0.8 : 0.1]);
		const extra = paint(2, () => [1, 0, 0, 0.6]);

		const covered = addCover(base, extra);

		expect(pixel(covered, 0, 0)).toEqual(pixel(base, 0, 0));
		expect(pixel(covered, 1, 0).a).toBeCloseTo(0.6);
		expect(pixel(covered, 1, 0).r).toBeCloseTo(0.2);
	});
});

describe("Bytes", () => {
	it("come back unchanged after being read as an image", () => {
		const bytes = Uint8Array.from([0, 1, 127, 255]);

		expect(toBytes(fromBytes(bytes, 1, 1))).toEqual(bytes);
	});
});
