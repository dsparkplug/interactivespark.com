// Draws the link preview images of the pages that have their own (see UI.md). Run `bun run images:pages` after
// changing what they show; it starts a dev server and headless Chromium with WebGPU for the bus shelter capture.
import path from "node:path";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import { hideOverlay, travelThenPause, waitForFrames, withForestBrowser, withForestServer } from "./forestBrowser.ts";
import { previewHeight, previewJpeg, previewWidth, wordmark } from "./previewImage.ts";

const root = path.resolve(import.meta.dirname, "..");
const titleFont = "Palatino Linotype, Palatino, Book Antiqua, serif";

function titleSvg(title: string, subtitle: string, backdrop: string): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${previewWidth}" height="${previewHeight}">
	${backdrop}
	<g font-family="${titleFont}">
		<text x="36" y="320" font-size="60" letter-spacing="4" fill="#ece4d4">${title}</text>
		<text x="38" y="370" font-size="26" fill="#ece4d4" fill-opacity="0.75">${subtitle}</text>
	</g>
</svg>`;
}

// Only the author's own photos are used, because a CC BY photo would need a credit that a link preview cannot show.
// The emu photo is left out because it shows people.
async function drawForestLife(): Promise<void> {
	const photos = ["kangaroo", "echidna", "gardenOrbWeaver", "ghostFungus"];
	const tile = 264;
	const gap = 12;
	const gridLeft = previewWidth - 36 - tile * 2 - gap;
	const gridTop = (previewHeight - tile * 2 - gap) / 2;
	const glow = `<radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
		<stop offset="0" stop-color="#e07a1f" stop-opacity="0.18" />
		<stop offset="1" stop-color="#e07a1f" stop-opacity="0" />
	</radialGradient>
	<ellipse cx="300" cy="330" rx="320" ry="220" fill="url(#glow)" />`;
	const tiles = await Promise.all(photos.map(async (name, index) => ({
		input: await sharp(path.join(root, "assets-source", "images", "forest-life", `${name}.jpg`))
			.resize(tile, tile, { fit: "cover", kernel: "lanczos3" })
			.toBuffer(),
		left: gridLeft + (index % 2) * (tile + gap),
		top: gridTop + Math.floor(index / 2) * (tile + gap),
	})));
	await sharp({ create: { width: previewWidth, height: previewHeight, channels: 3, background: "#05070c" } })
		.composite([{ input: Buffer.from(titleSvg("Forest Life", "Night animals and plants of the ACT", glow)) }, ...tiles, { input: Buffer.from(wordmark) }])
		.jpeg(previewJpeg)
		.toFile(path.join(root, "public", "og-forest-life.jpg"));
}

// At this seed the whole shelter stands clear on the right of the trail, with nothing in front of it. The Yowie waits
// hunched on the bench for as long as the settings allow, and the capture is taken while it is still there.
const shelterSeed = 1;
const yowie = "yowie";
const yowieConfig = { discoveries: { yowie: { waitTime: 10 } } };
const yowieSettle = 3000;

// The functions passed to page.waitForFunction and page.evaluate run in the browser.
async function captureYowie(browser: Browser, baseUrl: string): Promise<Buffer> {
	const page = await browser.newPage({ viewport: { width: previewWidth, height: previewHeight }, deviceScaleFactor: 2 });
	const config = encodeURIComponent(JSON.stringify(yowieConfig));
	await page.goto(`${baseUrl}?seed=${shelterSeed}&test&quality=high&place=${yowie}&config=${config}`);
	await waitForFrames(page);
	await hideOverlay(page);
	await travelThenPause(page, 3);
	// A discovery is placed only once its model has been drawn, so this also waits for the Yowie to load.
	await page.waitForFunction((type) => {
		const shown: string | undefined = window.__sparkTest?.simulation.discovery?.type;
		return shown === type;
	}, yowie, { timeout: 60_000 });
	await page.waitForTimeout(yowieSettle);
	const phase: string | undefined = await page.evaluate(() => window.__sparkTest?.simulation.discovery?.phase);
	if (phase !== "hidden")
		throw new Error(`The Yowie had already moved on (${phase}) when the capture was taken.`);
	return page.screenshot();
}

// The title sits over the dark trees on the left, with a shade behind it so it reads on any capture.
async function drawShelterStories(screenshot: Buffer): Promise<void> {
	const shade = `<linearGradient id="shade" x1="0" x2="1" y1="0" y2="0">
		<stop offset="0" stop-color="#05070c" stop-opacity="0.8" />
		<stop offset="0.5" stop-color="#05070c" stop-opacity="0" />
	</linearGradient>
	<rect width="${previewWidth}" height="${previewHeight}" fill="url(#shade)" />`;
	const title = titleSvg("Bus Shelter Stories", "Canberra stories hidden in a night forest", shade);
	await sharp(screenshot)
		.resize(previewWidth, previewHeight, { kernel: "lanczos3" })
		.composite([{ input: Buffer.from(title) }, { input: Buffer.from(wordmark) }])
		.jpeg(previewJpeg)
		.toFile(path.join(root, "public", "og-bus-shelter-stories.jpg"));
}

await drawForestLife();
await drawShelterStories(await withForestServer((baseUrl) => withForestBrowser((browser) => captureYowie(browser, baseUrl))));
