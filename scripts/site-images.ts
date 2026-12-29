// Regenerates the link preview image (public/og-image.jpg) from the live forest, and the home-screen icon
// (public/apple-touch-icon.png) from the favicon. Run `bun run images` only when a new image is wanted (see UI.md).
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import { hideOverlay, waitForFrames, withForestBrowser, withForestServer } from "./forestBrowser.ts";
import { previewHeight as height, previewJpeg, previewWidth as width, wordmark } from "./previewImage.ts";

const root = path.resolve(import.meta.dirname, "..");
// The forest renders at twice the image size and is scaled down, which keeps its edges crisp.
const supersample = 2;
// Chosen by eye: here the kangaroo stands clear of the plants, on the right of the trail.
const seed = 1;
const subject = "kangaroo";
const spot = "5.5,2";
// The spark stays at the start of the trail, because where it stops after travelling varies with the frame rate. With
// hardly any of the screen counting as the trail, it pauses there and its light widens.
const config = encodeURIComponent(JSON.stringify({ travel: { maxSpeed: 0, trackInner: 0, trackOuter: 0.05 } }));
const revealSettle = 4000;

// The functions passed to page.waitForFunction and page.evaluate run in the browser.
async function captureForest(browser: Browser, baseUrl: string): Promise<Buffer> {
	const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: supersample });
	await page.goto(`${baseUrl}?seed=${seed}&test&quality=high&place=${subject}&at=${spot}&config=${config}`);
	await waitForFrames(page);
	await hideOverlay(page);
	await page.mouse.move(width / 2, height * 0.32);
	// A discovery is placed only once its model has been drawn, so this also waits for the kangaroo to load.
	await page.waitForFunction(() => window.__sparkTest?.simulation.discovery?.revealed === true, null, { timeout: 60_000 });
	await page.waitForTimeout(revealSettle);
	return page.screenshot();
}

const screenshot = await withForestServer((baseUrl) => withForestBrowser((browser) => captureForest(browser, baseUrl)));
await sharp(screenshot)
	.resize(width, height, { kernel: "lanczos3" })
	.composite([{ input: Buffer.from(wordmark) }])
	.jpeg(previewJpeg)
	.toFile(path.join(root, "public", "og-image.jpg"));

// iOS rounds the corners itself, so the icon is drawn square.
const favicon = (await readFile(path.join(root, "public", "favicon.svg"), "utf8")).replace(' rx="14"', "");
await sharp(Buffer.from(favicon), { density: 288 }).resize(180, 180).png().toFile(path.join(root, "public", "apple-touch-icon.png"));
