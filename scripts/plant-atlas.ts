// Cleans the plant images and packs them into one atlas, with every smaller version made here rather than on the GPU,
// so that each plant keeps its cover at the materials' cut-off. See "Plant images" in docs/guides/ASSETS.md.
import { checkAtlasRoom, visiblePlant } from "../build/plantAtlasChecks.ts";
import {
	addCover,
	cleanAlpha,
	clearAbove,
	clearBelow,
	clearBorder,
	coverage,
	createImage,
	crop,
	flipVertically,
	fromBytes,
	keepCoverage,
	limitBrightness,
	type Line,
	padCell,
	paste,
	type PlantBounds,
	type PlantImage,
	removeMagenta,
	removePink,
	shrinkTo,
	spreadColours,
	type ThickenOptions,
	thickenThinParts,
	toBytes,
	visibleBounds,
} from "../build/plantImages.ts";
import { alphaCutoff } from "../src/experience/shared/alphaCutoff.ts";

interface Recipe {
	clean: (image: PlantImage) => PlantImage;
	brightness: { knee: number; limit: number };
	thicken?: ThickenOptions;
	sturdy?: readonly number[];
	where?: ThickenOptions["where"];
}

interface PlantSource {
	name: string;
	bytes: Uint8Array;
	size: number;
}

interface AtlasVersion {
	width: number;
	height: number;
	bytes: Uint8Array;
}

interface PlantAtlas {
	versions: AtlasVersion[];
	layout: { columns: number; rows: number; cellSize: number; margin: number; bounds: Record<string, PlantBounds> };
}

const cellSize = 512;
// One texel of clear margin is left in the smallest version, where a cell is 32 pixels wide.
const levels = 5;
const margin = 2 ** (levels - 1);
const contentSize = cellSize - margin * 2;
// How thin a part must be to be thickened in a smaller version, and by how much, in that version's texels.
const thinTexels = 0.8;
const growthTexels = 0.35;
const columns = 4;
const rows = 3;
const flowerless = { knee: 0.3, limit: 0.57 };
const flowering = { knee: 0.55, limit: 0.8 };
// The kangaroo grass's stems and seed heads above this line are left out of its smallest version. In the next one up
// they are thickened and laid over it, adding to its cover, because thinning the leaves to make room breaks them up.
const grassLeafTops: Line = [
	[0, 0.45], [0.2, 0.42], [0.24, 0.5], [0.31, 0.5], [0.32, 0.42], [0.39, 0.42], [0.4, 0.45], [0.44, 0.45], [0.46, 0.38],
	[0.5, 0.29], [0.53, 0.4], [0.57, 0.45], [0.59, 0.38], [0.64, 0.3], [0.73, 0.27], [0.74, 0.5], [0.8, 0.47], [1, 0.44],
];
const distantGrassCell = 32;
const sturdyStemsCell = 64;

const stalk = (x: number): boolean => Math.abs(x - 0.5) < 0.02;

// sturdy lists the smaller versions whose thin parts are thickened so that stems do not break up. It is left out where
// that would close the gaps between leaves, and limited to one part of the image by where.
const recipes: Readonly<Record<string, Recipe>> = {
	bracken: {
		clean: (image) => removeMagenta(image, { blue: 0.7, red: 1.6, clear: 0.2, solid: 0.8 }),
		thicken: { opening: 12, growth: 2, where: stalk },
		sturdy: [2, 3, 4],
		where: stalk,
		brightness: flowerless,
	},
	silverWattle: {
		clean: (image) => removeMagenta(image, { blue: 0.82, red: 1.3, yellowest: 1.15, leafYellow: 0.35, clear: 0.2, solid: 0.65 }),
		sturdy: [2, 3, 4],
		brightness: flowering,
	},
	silverWattleLeaves: {
		clean: (image) => removeMagenta(image, { blue: 0.82, red: 1.3, yellowest: 1.15, leafYellow: 0.35, clear: 0.2, solid: 0.65 }),
		sturdy: [2, 3],
		brightness: flowerless,
	},
	lomandra: {
		clean: (image) => removeMagenta(image, { blue: 0.7, red: 1.2, clear: 0.2, solid: 0.75 }),
		sturdy: [2],
		brightness: flowering,
	},
	sheOak: {
		// Every piece grows from the bottom of its image, and this one hangs from the top of its own.
		clean: (image) => flipVertically(removePink(cleanAlpha(image, 0.1, 0.85), 0.8, 1.22)),
		sturdy: [2],
		brightness: flowerless,
	},
	teaTree: {
		clean: (image) => cleanAlpha(image, 0.1, 0.9),
		brightness: flowering,
	},
	teaTreeLeaves: {
		clean: (image) => cleanAlpha(image, 0.1, 0.9),
		brightness: flowerless,
	},
	kangarooGrass: {
		clean: (image) => cleanAlpha(image, 0.15, 0.75),
		thicken: { opening: 5, growth: 2 },
		sturdy: [2],
		brightness: flowerless,
	},
	everlasting: {
		clean: (image) => cleanAlpha(image, 0.1, 0.9),
		brightness: flowering,
	},
	coralPea: {
		clean: (image) => cleanAlpha(image, 0.1, 0.9),
		thicken: { opening: 7, growth: 3 },
		sturdy: [2, 3],
		brightness: flowering,
	},
	flaxLily: {
		clean: (image) => cleanAlpha(image, 0.1, 0.9),
		thicken: { opening: 4, growth: 3, where: (_x, y) => y < 0.62 },
		sturdy: [2, 3],
		brightness: flowering,
	},
};

function smallerVersions(image: PlantImage, { sturdy = [], where }: Pick<Recipe, "sturdy" | "where">): PlantImage[] {
	const cover = coverage(image, alphaCutoff);
	const versions = [image];
	for (let level = 1; level < levels; level++) {
		const size = cellSize / 2 ** level;
		const border = margin / 2 ** level;
		const texel = 2 ** level;
		const source = sturdy.includes(level)
			? thickenThinParts(image, alphaCutoff, { opening: texel * thinTexels, growth: texel * growthTexels, where })
			: image;
		const smaller = clearBorder(shrinkTo(source, size, size), border);
		versions.push(keepCoverage(smaller, alphaCutoff, cover));
	}
	return versions;
}

function thickenedStems(stems: PlantImage, size: number): PlantImage {
	const texel = cellSize / size;
	const thick = thickenThinParts(stems, alphaCutoff, { opening: texel * thinTexels, growth: texel * growthTexels });
	return clearBorder(shrinkTo(thick, size, size), margin / texel);
}

function buildCell(source: PlantImage, name: string): { versions: PlantImage[]; bounds: PlantBounds } {
	const recipe = recipes[name];
	if (!recipe)
		throw new Error(`There is no recipe for ${name}.`);

	const { clean, thicken, brightness } = recipe;
	const spread = spreadColours(limitBrightness(clean(source), brightness.knee, brightness.limit), 0.9);
	const full = thicken ? thickenThinParts(spread, alphaCutoff, thicken) : spread;
	const content = shrinkTo(full, contentSize, contentSize);
	const cell = padCell(content, margin);
	const versions = smallerVersions(cell, recipe);
	if (name === "kangarooGrass") {
		const leaves = padCell(clearAbove(content, grassLeafTops), margin);
		const stems = padCell(clearBelow(content, grassLeafTops), margin);
		const distant = smallerVersions(leaves, recipe);
		versions.forEach((version, level) => {
			if (version.width <= distantGrassCell)
				versions[level] = distant[level] ?? version;
			else if (version.width === sturdyStemsCell)
				versions[level] = addCover(version, thickenedStems(stems, version.width));
		});
	}
	const bounds = visibleBounds(crop(versions[0] ?? cell, margin, margin, contentSize, contentSize), alphaCutoff);
	return { versions, bounds: visiblePlant(name, bounds, alphaCutoff) };
}

// Builds the atlas from each plant's full-size pixels, in the order of their cells.
export function buildPlantAtlas(plants: readonly PlantSource[]): PlantAtlas {
	checkAtlasRoom(plants.length, columns, rows);
	const atlases = Array.from({ length: levels }, (_, level) => {
		const cell = cellSize / 2 ** level;
		return createImage(columns * cell, rows * cell);
	});
	const bounds: Record<string, PlantBounds> = {};
	const rounded = (value: number): number => Math.round(value * 1e4) / 1e4;
	for (const [index, { name, bytes, size }] of plants.entries()) {
		const cell = buildCell(fromBytes(bytes, size, size), name);
		const { left, top, right, bottom } = cell.bounds;
		bounds[name] = { left: rounded(left), top: rounded(top), right: rounded(right), bottom: rounded(bottom) };
		for (const [level, atlas] of atlases.entries()) {
			const version = cell.versions[level];
			if (version)
				paste(atlas, version, (index % columns) * version.width, Math.floor(index / columns) * version.height);
		}
	}
	return {
		versions: atlases.map((atlas) => ({ width: atlas.width, height: atlas.height, bytes: toBytes(atlas) })),
		layout: { columns, rows, cellSize, margin, bounds },
	};
}

export function hasPlantRecipe(name: string): boolean {
	return name in recipes;
}
