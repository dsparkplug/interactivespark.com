// What the scripts that open the forest in a browser share: a dev server, headless Chromium with a GPU, and the steps
// every capture takes.
import path from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const framesBeforeCapture = 60;

// Runs the work against a dev server on a free port and closes the server however the work ends.
export async function withForestServer(work) {
	const server = await createServer({ root, configFile: path.join(root, "vite.config.ts"), logLevel: "error", server: { port: 0 } });
	try {
		await server.listen();
		const baseUrl = server.resolvedUrls?.local[0];
		if (!baseUrl)
			throw new Error("The Vite dev server did not report a local URL.");

		return await work(baseUrl);
	} finally {
		await server.close();
	}
}

export async function withForestBrowser(work) {
	const browser = await chromium.launch({ channel: "chromium", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
	try {
		return await work(browser);
	} finally {
		await browser.close();
	}
}

/* global window -- the functions passed to page.waitForFunction and page.evaluate run in the browser. */
export async function waitForFrames(page) {
	await page.waitForFunction((count) => (window.__sparkTest?.frameCount ?? 0) > count, framesBeforeCapture, { timeout: 120_000 });
}

export async function hideOverlay(page) {
	await page.addStyleTag({ content: "header, footer, button { visibility: hidden !important; }" });
}

// Points down the trail for the given distance, then up into the dark, which stops the spark.
export async function travelThenPause(page, metres) {
	const { width, height } = page.viewportSize();
	const start = await page.evaluate(() => window.__sparkTest?.simulation.travelDistance ?? 0);
	await page.mouse.move(width / 2, height * 0.67);
	await page.waitForFunction(
		(target) => (window.__sparkTest?.simulation.travelDistance ?? 0) >= target,
		start + metres,
		{ timeout: 30_000, polling: 16 },
	);
	await page.mouse.move(width / 2, height * 0.32, { steps: 10 });
}
