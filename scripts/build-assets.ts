// Turns the downloaded source assets in assets-source/ into the files the site ships in src/experience/assets/files/.
// Run with `bun run assets` after adding or changing a source asset; the output is committed.
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NodeIO, type Transform } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, metalRough, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp, { type OverlayOptions, type Region } from "sharp";
import { missingFiles, replaceFolder } from "../build/assetFolders.ts";
import { imageLabelXmp, plantLabel } from "../build/imageLabel.ts";
import { isTripoExport, originalModel, tripoLabel } from "../build/modelLabel.ts";
import { squareSize } from "../build/plantAtlasChecks.ts";
import { sourceEnumValue, sourceEnumValues } from "../build/sourceEnum.ts";
import { paintGoannaMarkings } from "./goanna-markings.ts";
import { buildPlantAtlas, hasPlantRecipe } from "./plant-atlas.ts";
import { markSpines } from "./spine-heights.ts";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "assets-source");
const output = path.join(root, "src", "experience", "assets", "files");
const siteOutput = path.join(root, "src", "assets");
const sizes = [1024, 512];

const assetTypes = await readFile(path.join(root, "src", "experience", "types", "Assets.ts"), "utf8");
const textureSets = sourceEnumValues(assetTypes, "TextureSet");
const modelNames = sourceEnumValues(assetTypes, "ModelName");
const plantNames = sourceEnumValues(assetTypes, "PlantImage");
const goanna = sourceEnumValue(assetTypes, "ModelName", "Goanna");
const echidna = sourceEnumValue(assetTypes, "ModelName", "Echidna");
interface TextureMap {
	suffix: string;
	name: string;
	quality: number;
}

const maps: readonly TextureMap[] = [
	{ suffix: "diff", name: "colour", quality: 82 },
	{ suffix: "nor_gl", name: "normal", quality: 92 },
	{ suffix: "arm", name: "arm", quality: 88 },
];

// Straight grass blades in Foliage006, found from its opacity map. Each blade's tip is at the top.
const blades = [
	{ x: 543, y: 19, w: 22, h: 452 },
	{ x: 215, y: 23, w: 33, h: 419 },
	{ x: 391, y: 35, w: 30, h: 424 },
	{ x: 80, y: 55, w: 34, h: 926 },
	{ x: 227, y: 504, w: 33, h: 512 },
	{ x: 394, y: 532, w: 31, h: 466 },
	{ x: 536, y: 539, w: 34, h: 465 },
];
const bladeCell = { width: 64, height: 512 };

const bladeFolder = path.join(source, "textures", "Foliage006");
const bladeColour = path.join(bladeFolder, "Foliage006_1K-JPG_Color.jpg");
const bladeOpacity = path.join(bladeFolder, "Foliage006_1K-JPG_Opacity.jpg");
const snakeInput = path.join(source, "images", "redBellyBlackSnake.png");
const forestLifeFolder = path.join(source, "images", "forest-life");
const forestLifeSize = 320;

// A square, in source pixels, for a Forest Life photo whose subject is too small in a centred crop.
const forestLifeCrops: Readonly<Record<string, Region>> = {
	echidna: { left: 302, top: 98, width: 1020, height: 1020 },
	emu: { left: 917, top: 392, width: 235, height: 235 },
	gardenOrbWeaver: { left: 220, top: 460, width: 680, height: 680 },
	kangaroo: { left: 120, top: 430, width: 720, height: 720 },
	koala: { left: 0, top: 40, width: 768, height: 768 },
	lyrebird: { left: 198, top: 627, width: 496, height: 496 },
	possum: { left: 300, top: 480, width: 520, height: 520 },
	vermilionGrisette: { left: 466, top: 549, width: 422, height: 422 },
	ghostFungus: { left: 120, top: 0, width: 900, height: 900 },
	goanna: { left: 30, top: 0, width: 683, height: 683 },
	redBellyBlackSnake: { left: 410, top: 160, width: 480, height: 480 },
};

function textureInput(set: string, map: TextureMap): string {
	return path.join(source, "textures", set, `${set}_${map.suffix}_1k.jpg`);
}

function plantInput(name: string): string {
	const folder = path.join(source, "images", "plants");
	const png = path.join(folder, `${name}.png`);
	return existsSync(png) ? png : path.join(folder, `${name}.webp`);
}

function croppedPhotoInput(name: string): string {
	return path.join(forestLifeFolder, `${name}.jpg`);
}

function modelInput(name: string): string {
	return path.join(source, "models", `${name}.glb`);
}

async function buildTextures(files: string): Promise<void> {
	for (const set of textureSets) {
		const folder = path.join(files, "textures", set);
		await mkdir(folder, { recursive: true });
		for (const map of maps) {
			const input = textureInput(set, map);
			for (const size of sizes)
				await sharp(input).resize(size, size).webp({ quality: map.quality }).toFile(path.join(folder, `${map.name}-${size}.webp`));
		}
	}
}

// Packs the blades side by side, each scaled to the cell height and standing on the bottom edge, as greyscale
// with alpha so the material can tint them to any palette colour.
async function buildBladeAtlas(files: string): Promise<void> {
	const width = bladeCell.width * blades.length;
	const composites: OverlayOptions[] = [];
	for (const [index, blade] of blades.entries()) {
		const scale = bladeCell.height / blade.h;
		const bladeWidth = Math.max(1, Math.round(blade.w * scale));
		const region = { left: blade.x, top: blade.y, width: blade.w, height: blade.h };
		const grey = await sharp(bladeColour)
			.extract(region)
			.greyscale()
			.normalise({ lower: 2, upper: 98 })
			.linear(0.55, 95)
			.resize(bladeWidth, bladeCell.height)
			.raw()
			.toBuffer();
		const alpha = await sharp(bladeOpacity).extract(region).greyscale().resize(bladeWidth, bladeCell.height).raw().toBuffer();
		const rgba = Buffer.alloc(bladeWidth * bladeCell.height * 4);
		for (let i = 0; i < bladeWidth * bladeCell.height; i++) {
			const shade = grey[i] ?? 0;
			rgba.set([shade, shade, shade, alpha[i] ?? 0], i * 4);
		}
		const input = await sharp(rgba, { raw: { width: bladeWidth, height: bladeCell.height, channels: 4 } }).png().toBuffer();
		composites.push({ input, left: index * bladeCell.width + Math.floor((bladeCell.width - bladeWidth) / 2), top: 0 });
	}

	await mkdir(path.join(files, "textures"), { recursive: true });
	await sharp({ create: { width, height: bladeCell.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
		.composite(composites)
		.webp({ quality: 90, alphaQuality: 90 })
		.toFile(path.join(files, "textures", "blades.webp"));
	const layout = { count: blades.length, cellWidth: bladeCell.width, cellHeight: bladeCell.height };
	await writeFile(path.join(files, "textures", "blades.json"), JSON.stringify(layout) + "\n");
}

// Each version of the atlas is its own file, named after the width of its cells, and is loaded as one mipmap of the
// texture. exact keeps the colours under the clear pixels, which filtering would otherwise blend with black.
async function buildPlants(files: string): Promise<void> {
	const folder = path.join(files, "textures", "plants");
	await mkdir(folder, { recursive: true });
	const plants = await Promise.all(plantNames.map(async (name) => {
		const file = plantInput(name);
		const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
		return { name, bytes: data, size: squareSize(path.relative(root, file), info.width, info.height) };
	}));
	const { versions, layout } = buildPlantAtlas(plants);
	for (const { width, height, bytes } of versions) {
		await sharp(Buffer.from(bytes), { raw: { width, height, channels: 4 } })
			.withXmp(imageLabelXmp(plantLabel))
			.webp({ quality: 85, alphaQuality: 90, exact: true })
			.toFile(path.join(folder, `${width / layout.columns}.webp`));
	}
	await writeFile(path.join(folder, "plants.json"), JSON.stringify(layout, null, "\t") + "\n");
}

// Per-model reductions. Scans and detailed downloads are simplified to roughly the triangle budget of the rest.
const simplifyRatios: Readonly<Record<string, number>> = { kangaroo: 0.25 };
const modelTextureSize = 512;

// Every model in the ModelName enum ships under its own name: spec-gloss materials converted to metal-rough (which
// three.js reads), duplicates and unused data removed, textures shrunk to WebP, heavy meshes simplified, geometry
// quantised and meshopt-compressed, and Tripo's models labelled as AI-generated. Cloudflare does not compress .glb
// responses, so this is the only compression they get.
async function processModels(files: string): Promise<void> {
	const folder = path.join(files, "models");
	await mkdir(folder, { recursive: true });
	await MeshoptSimplifier.ready;
	await MeshoptEncoder.ready;
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
	for (const name of modelNames) {
		const document = await io.read(modelInput(name));
		if (name === goanna)
			await paintGoannaMarkings(document, sharp);
		if (name === echidna)
			markSpines(document);
		const transforms: Transform[] = [metalRough(), dedup()];
		const ratio = simplifyRatios[name];
		if (ratio)
			transforms.push(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }));
		transforms.push(
			textureCompress({ encoder: sharp, targetFormat: "webp", resize: [modelTextureSize, modelTextureSize] }),
			prune(),
			meshopt({ encoder: MeshoptEncoder, level: "medium" }),
		);
		await document.transform(...transforms);
		if (isTripoExport(await readFile(originalModel(source, name)))) {
			const asset = document.getRoot().getAsset();
			asset.extras = Object.assign({}, asset.extras, tripoLabel);
		}
		await io.write(path.join(folder, `${name}.glb`), document);
	}
}

// The error page's snake: cropped to the body, with room on the right for the tongue the page draws, and the
// black background turned transparent so it sits on any background.
async function buildSnake(): Promise<Buffer> {
	const { data, info } = await sharp(snakeInput)
		.extract({ left: 24, top: 398, width: 1000, height: 242 })
		.extend({ right: 40, background: "#000000" })
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const pixels = info.width * info.height;
	const rgba = Buffer.alloc(pixels * 4);
	for (let i = 0; i < pixels; i++) {
		const [r = 0, g = 0, b = 0] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
		rgba.set([r, g, b, Math.min(255, Math.max(r, g, b) * 16)], i * 4);
	}
	return sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } })
		.webp({ quality: 85, alphaQuality: 90 })
		.toBuffer();
}

// The Forest Life page's photos, as small squares. The page shows them at up to 9rem, so 320 pixels covers a screen
// of twice the usual pixel density.
async function buildForestLifePhotos(folder: string): Promise<void> {
	await mkdir(folder, { recursive: true });
	const photos = (await readdir(forestLifeFolder)).filter((file) => file.endsWith(".jpg"));
	for (const file of photos) {
		const name = path.basename(file, ".jpg");
		const photo = sharp(path.join(forestLifeFolder, file)).rotate();
		const region = forestLifeCrops[name];
		if (region)
			photo.extract(region);
		await photo
			.resize(forestLifeSize, forestLifeSize, { fit: "cover" })
			.webp({ quality: 78 })
			.toFile(path.join(folder, `${name}.webp`));
	}
}

const inputs = [
	...textureSets.flatMap((set) => maps.map((map) => textureInput(set, map))),
	bladeColour,
	bladeOpacity,
	...modelNames.map(modelInput),
	...plantNames.map(plantInput),
	snakeInput,
	forestLifeFolder,
	// A renamed photo would otherwise lose its crop without a word.
	...Object.keys(forestLifeCrops).map(croppedPhotoInput),
];
const missing = missingFiles(inputs);
if (missing.length > 0) {
	console.error("Missing source assets, so nothing was changed:");
	for (const file of missing)
		console.error(`  ${path.relative(root, file)}`);
	process.exit(1);
}

const uncleaned = plantNames.filter((name) => !hasPlantRecipe(name));
if (uncleaned.length > 0) {
	console.error(`Nothing was changed, because scripts/plant-atlas.ts has no recipe for: ${uncleaned.join(", ")}`);
	process.exit(1);
}

// Every output is rebuilt from empty, so an asset taken out of TextureSet or ModelName stops shipping.
const snake = await buildSnake();
await replaceFolder(output, async (staging) => {
	await buildTextures(staging);
	await buildBladeAtlas(staging);
	await buildPlants(staging);
	await processModels(staging);
});
await mkdir(siteOutput, { recursive: true });
await writeFile(path.join(siteOutput, "redBellyBlackSnake.webp"), snake);
await replaceFolder(path.join(siteOutput, "forest-life"), buildForestLifePhotos);
console.log("Assets written to src/experience/assets/files and src/assets.");
