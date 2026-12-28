import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import layout from "../src/experience/assets/files/textures/plants/plants.json";
import { frondOutline } from "../src/experience/procedural/plantForms";
import { alphaCutoff as cutoff } from "../src/experience/shared/alphaCutoff.ts";
import { PlantImage } from "../src/experience/types/Assets.ts";
import { plantLabel } from "./imageLabel.ts";
import { coverage, crop, fromBytes, pieceSizes, type PlantImage as Image, visibleBounds } from "./plantImages.ts";

const root = path.resolve(import.meta.dirname, "..");
const originals = path.join(root, "assets-source", "images", "plants");
const shipped = path.join(root, "src", "experience", "assets", "files", "textures", "plants");
const cellSizes = [512, 256, 128, 64, 32];
const names = Object.values(PlantImage);
const flowering = new Set([
	PlantImage.SilverWattle,
	PlantImage.Lomandra,
	PlantImage.TeaTree,
	PlantImage.Everlasting,
	PlantImage.CoralPea,
	PlantImage.FlaxLily,
]);

const atlases = new Map<number, Image>();

function cell(name: PlantImage, size: number): Image {
	const atlas = atlases.get(size);
	if (!atlas)
		throw new Error(`There is no atlas with ${size}-pixel cells.`);

	const index = names.indexOf(name);
	return crop(atlas, (index % layout.columns) * size, Math.floor(index / layout.columns) * size, size, size);
}

function largestShare(image: Image): number {
	const sizes = pieceSizes(image, cutoff);
	return (sizes[0] ?? 0) / sizes.reduce((sum, size) => sum + size, 0);
}

function visibleColours(image: Image): { r: number; g: number; b: number }[] {
	const colours: { r: number; g: number; b: number }[] = [];
	for (let at = 0; at < image.data.length; at += 4) {
		if ((image.data[at + 3] ?? 0) >= cutoff)
			colours.push({ r: image.data[at] ?? 0, g: image.data[at + 1] ?? 0, b: image.data[at + 2] ?? 0 });
	}
	return colours;
}

beforeAll(async () => {
	for (const size of cellSizes) {
		const { data, info } = await sharp(path.join(shipped, `${size}.webp`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		atlases.set(size, fromBytes(data, info.width, info.height));
	}
});

describe("The plant atlas", () => {
	it("has a file for each size and nothing else", () => {
		const files = readdirSync(shipped).filter((file) => file.endsWith(".webp")).sort();

		expect(files).toEqual(cellSizes.map((size) => `${size}.webp`).sort());
	});

	it("gives every plant a cell and its bounds", () => {
		expect(Object.keys(layout.bounds)).toEqual(names);
		expect(layout.columns * layout.rows).toBeGreaterThanOrEqual(names.length);
		for (const size of cellSizes)
			expect(atlases.get(size)).toMatchObject({ width: size * layout.columns, height: size * layout.rows });
	});

	it("is labelled as AI-generated at every size", async () => {
		for (const size of cellSizes) {
			const { xmp } = await sharp(path.join(shipped, `${size}.webp`)).metadata();

			const text = xmp?.toString("utf8") ?? "";
			expect(text).toContain(plantLabel.label);
			expect(text).toContain(`Iptc4xmpExt:DigitalSourceType="${plantLabel.digitalSourceType}"`);
		}
	});

	it.each(names)("keeps the cover of %s as it shrinks", (name) => {
		const full = coverage(cell(name, 512), cutoff);

		for (const size of cellSizes.filter((smaller) => smaller >= 128))
			expect(Math.abs(coverage(cell(name, size), cutoff) / full - 1)).toBeLessThan(0.05);
	});

	it.each(names)("keeps a clear edge around %s at every size", (name) => {
		for (const size of cellSizes) {
			const margin = layout.margin * size / layout.cellSize / size;
			const { left, top, right, bottom } = visibleBounds(cell(name, size), cutoff);

			expect(Math.min(left, top, 1 - right, 1 - bottom)).toBeGreaterThanOrEqual(margin);
		}
	});

	it.each([PlantImage.CoralPea, PlantImage.FlaxLily, PlantImage.Bracken])("keeps the stems of %s whole at 128 pixels", (name) => {
		expect(largestShare(cell(name, 128))).toBeGreaterThan(0.9);
	});

	// The bracken's card leaves out the corners beyond this outline, whose width is a share of the part that shows.
	it("fits the bracken inside the outline its fronds are drawn with", () => {
		const { left, right } = layout.bounds.bracken;
		const halfWidth = Math.max(0.5 - left, right - 0.5);
		const frond = cell(PlantImage.Bracken, 512);
		const content = layout.cellSize - layout.margin * 2;
		let outside = 0;
		for (let y = 0; y < content; y++) {
			const side = frondOutline(1 - y / content) * halfWidth;
			for (let x = 0; x < content; x++) {
				const alpha = frond.data[((y + layout.margin) * frond.width + x + layout.margin) * 4 + 3] ?? 0;
				if (alpha >= cutoff && Math.abs(x / content - 0.5) > side + 0.005)
					outside++;
			}
		}

		expect(outside).toBe(0);
	});

	it("has no floating seed heads on the kangaroo grass at a distance", () => {
		for (const size of [128, 64, 32])
			expect(largestShare(cell(PlantImage.KangarooGrass, size))).toBeGreaterThan(0.9);
		expect(visibleBounds(cell(PlantImage.KangarooGrass, 32), cutoff).top).toBeGreaterThan(0.25);
	});

	it("keeps the kangaroo grass's seed heads down to 64 pixels", () => {
		for (const size of [128, 64])
			expect(visibleBounds(cell(PlantImage.KangarooGrass, size), cutoff).top).toBeLessThan(0.1);
	});

	it.each([PlantImage.Bracken, PlantImage.SilverWattle, PlantImage.SilverWattleLeaves, PlantImage.Lomandra])(
		"leaves no magenta on %s",
		(name) => {
			const colours = visibleColours(cell(name, 512));
			const pink = colours.filter(({ r, g, b }) => Math.min(r, b) > g * 1.1 && Math.min(r, b) - g > 0.06);

			expect(pink.length / colours.length).toBeLessThan(0.002);
		},
	);

	// The material lowers the brightness of anything this red, which only flowers may be.
	it("keeps everything on the plants without flowers below the brightness of a petal", () => {
		for (const name of names.filter((candidate) => !flowering.has(candidate))) {
			const colours = visibleColours(cell(name, 512));
			const bright = colours.filter(({ r }) => r > 0.62);

			expect(bright.length / colours.length).toBeLessThan(0.001);
		}
	});
});

// The public repository leaves the source assets out.
describe.runIf(existsSync(originals))("The plant images", () => {
	it("still have the Content Credentials the flowering tea-tree came with", () => {
		const original = readFileSync(path.join(originals, "teaTree.png"));

		expect(original.includes("caBX")).toBe(true);
		expect(original.includes("c2pa.watermarked")).toBe(true);
		expect(original.includes("trainedAlgorithmicMedia")).toBe(true);
	});

	it("are all used", () => {
		const files = readdirSync(originals).map((file) => path.parse(file).name);

		expect(files.sort()).toEqual([...names].sort());
	});
});
