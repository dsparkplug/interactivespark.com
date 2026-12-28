import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test as base } from "@playwright/test";
import { bandcampPlayerUrl } from "../src/music/bandcampPlayerUrl";
import { spotifyTrackId } from "../src/music/tuneLabels";
import { musicStorage, type StoredMusic } from "../src/storage/storageKeys";
import { firstTrackWithCopy } from "../src/test/bandcampCopies";
import { escapeRegExp } from "../src/test/patterns";
import { SetupWarning } from "../src/types/SetupWarning";

export { expect };

interface Fixtures {
	// Every uncaught error on the page. The test fails at the end if any are left, so a test that expects one removes it.
	pageErrors: string[];
	// Every warning that the test ran with other settings than it asked for, without a model, texture or bone, or without
	// the torch's light.
	consoleWarnings: string[];
	// Every report that the Content-Security-Policy, which `vite preview` sends as Cloudflare Pages does, blocked something.
	policyViolations: string[];
}

const setupWarning = new RegExp(Object.values(SetupWarning).map(escapeRegExp).join("|"), "i");

export const test = base.extend<Fixtures>({
	pageErrors: [async ({ page }, use) => {
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await use(errors);
		expect(errors, "uncaught errors on the page").toEqual([]);
	}, { auto: true }],
	consoleWarnings: [async ({ page }, use) => {
		const warnings: string[] = [];
		page.on("console", (message) => {
			if (message.type() === "warning" && setupWarning.test(message.text()))
				warnings.push(message.text());
		});
		await use(warnings);
		expect(warnings, "warnings that the page did not set up as the test asked").toEqual([]);
	}, { auto: true }],
	policyViolations: [async ({ page }, use) => {
		const violations: string[] = [];
		page.on("console", (message) => {
			if (message.type() === "error" && /Content Security Policy/i.test(message.text()))
				violations.push(message.text());
		});
		await use(violations);
		expect(violations, "requests the Content-Security-Policy blocked").toEqual([]);
	}, { auto: true }],
});

// Saves music state before the page loads, as a returning visitor would have it. Init scripts also run in every frame,
// and a refused third-party frame denies access to its storage, so only the page itself is seeded.
export async function seedMusic(page: Page, state: StoredMusic): Promise<void> {
	const saved = { key: musicStorage.key, value: JSON.stringify({ state, version: musicStorage.version }) };
	await page.addInitScript(({ key, value }) => {
		if (window === window.top)
			localStorage.setItem(key, value);
	}, saved);
}

// The track the tests that hand over between Spotify and Bandcamp use. It is looked up when one of them runs.
export function handoverTrack(): { id: string; title: string; bandcampUrl: string } {
	const { spotifyId, title, copy } = firstTrackWithCopy();
	return { id: spotifyTrackId(spotifyId), title, bandcampUrl: bandcampPlayerUrl(copy) };
}

// Headless browsers render WebGL on the CPU at a few frames per second, so tests that load the forest keep it sparse and
// draw it at a quarter of the resolution each way.
export const sparseForest = {
	trees: { perChunk: 8, canopyClusters: 0 },
	grass: { perChunk: 0 },
	rocks: { perChunk: 4 },
	particles: { count: 200 },
	backdrop: { starCount: 100, ridgeLayers: 1 },
	quality: { pixelRatioMax: 0.5, renderScale: 0.5 },
};

// Early frames can hold up the main thread for about 20 s, most likely compiling the forest's shaders in software (see
// "Software rendering" in docs/conventions/TESTING.md).
const startUpFrameWait = 40_000;

export async function waitForFrames(page: Page, count: number): Promise<void> {
	await expect.poll(() => page.evaluate(() => window.__sparkTest?.frameCount ?? 0), { timeout: startUpFrameWait }).toBeGreaterThan(count);
}

// Leaves the browser without WebGL2 or WebGPU, so the home page shows its static scene. That scene has the same overlay
// as the forest and nothing to render, which keeps a test of the overlay fast.
export async function showStaticScene(page: Page): Promise<void> {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, "gpu", { value: undefined });
		HTMLCanvasElement.prototype.getContext = () => null;
	});
}

// WCAG 2.2 at levels A and AA, and axe's own best practices.
const axeTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

// What axe finds wrong with the page as it stands, one line for each element, so a failure says what and where. The
// third-party players and the Turnstile check are frames the site does not write, so they are left out.
export async function accessibilityViolations(page: Page): Promise<string[]> {
	const { violations } = await new AxeBuilder({ page }).withTags(axeTags).exclude("iframe").analyze();
	return violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id}: ${node.target.join(" ")} (${violation.help})`));
}
