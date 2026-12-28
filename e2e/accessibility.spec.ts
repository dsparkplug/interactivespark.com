import type { Page } from "@playwright/test";
import sharp from "sharp";
import { homePage, indexedPages } from "../src/content/pageMeta";
import { DiscoveryType } from "../src/experience/types/Discovery";
import { colourThemeStorage, discoveryTallyStorage } from "../src/storage/storageKeys";
import { ColourTheme } from "../src/types/ColourTheme";
import { accessibilityViolations, expect, showStaticScene, sparseForest, test, waitForFrames } from "./fixtures";

const textPages = [...indexedPages.filter((page) => page.path !== homePage.path).map((page) => page.path), "/no-such-page"];

// The contact page loads Turnstile from Cloudflare, which the tests stand in for with nothing.
async function stubTurnstile(page: Page): Promise<void> {
	await page.route(/challenges\.cloudflare\.com/, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
}

async function chooseTheme(page: Page, theme: ColourTheme): Promise<void> {
	await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: colourThemeStorage.key, value: theme });
}

// Text pages need no forest, so these run on the desktop project only.
test.describe("text pages", () => {
	for (const theme of Object.values(ColourTheme)) {
		for (const path of textPages) {
			test(`${path} in the ${theme} theme has nothing axe can fault`, { tag: "@desktop" }, async ({ page }) => {
				await stubTurnstile(page);
				await chooseTheme(page, theme);

				await page.goto(path);
				await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

				expect(await accessibilityViolations(page)).toEqual([]);
			});
		}
	}
});

// Every type has been found before, so on a narrow window the tally overflows and its more button shows.
const counts = Object.fromEntries(Object.values(DiscoveryType).map((type) => [type, 3]));

async function seedTally(page: Page): Promise<void> {
	const saved = JSON.stringify({ state: { counts }, version: discoveryTallyStorage.version });
	await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: discoveryTallyStorage.key, value: saved });
	await page.setViewportSize({ width: 900, height: 800 });
}

// A key pressed in the forest dismisses the hint, so the tally shows in its place.
async function dismissHint(page: Page): Promise<void> {
	await page.getByRole("application", { name: "Interactive forest" }).focus();
	await page.keyboard.press("Shift");
}

test.describe("home page", () => {
	test("has nothing axe can fault with each panel open", { tag: "@desktop" }, async ({ page }) => {
		await showStaticScene(page);
		await seedTally(page);
		await page.goto("/?seed=1&test");
		await dismissHint(page);
		await expect(page.getByRole("button", { name: "Show all discoveries" })).toBeVisible();
		const found: Record<string, string[]> = {};

		for (const name of ["Controls", "Comfort", "Show all discoveries", "Track list"]) {
			const button = page.getByRole("button", { name, exact: true });
			await button.click();
			await expect(button).toHaveAttribute("aria-expanded", "true");
			found[name] = await accessibilityViolations(page);
			await page.keyboard.press("Escape");
			await expect(button).toHaveAttribute("aria-expanded", "false");
		}

		expect(found).toEqual({ Controls: [], Comfort: [], "Show all discoveries": [], "Track list": [] });
	});

	// Easy movement shows the Ride button, which only the running forest offers.
	test("has nothing axe can fault over the running forest", { tag: "@desktop" }, async ({ page }) => {
		const config = {
			...sparseForest,
			accessibility: { easyMovement: true },
			textures: { enabled: false },
		};
		await seedTally(page);
		await page.goto(`/?seed=1&test&renderer=webgl&quality=low&config=${encodeURIComponent(JSON.stringify(config))}`);
		await dismissHint(page);
		await expect(page.getByRole("button", { name: "Ride" })).toBeVisible();

		expect(await accessibilityViolations(page)).toEqual([]);
	});
});

// The ring is drawn over the canvas, which covers the forest's whole element, so it is checked in the pixels on screen.
test("draws a focus ring over the running forest when it has keyboard focus", { tag: "@desktop" }, async ({ page }) => {
	await page.goto("/?seed=1&test&renderer=webgl&quality=low");
	await waitForFrames(page, 2);
	const edge = { x: 0, y: 300, width: 1, height: 1 };

	await page.keyboard.press("Tab");
	await expect(page.getByRole("application", { name: "Interactive forest" })).toBeFocused();
	const { data } = await sharp(await page.screenshot({ clip: edge })).raw().toBuffer({ resolveWithObject: true });

	// The focus colour is amber, far brighter in red than anything at the forest's dark edge.
	expect(data[0]).toBeGreaterThan(150);
});

// Windows high-contrast mode replaces the site's colours and drops shadows, so anything shown by those alone vanishes.
test.describe("high-contrast mode", () => {
	test("keeps the forest's focus, the chosen method and the current section visible", { tag: "@desktop" }, async ({ page }) => {
		await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
		await showStaticScene(page);
		await page.goto("/?seed=1&test");

		const forest = page.getByRole("application", { name: "Interactive forest" });
		await forest.focus();
		await expect(forest).toBeFocused();
		const ring = await forest.evaluate((element) => {
			const style = getComputedStyle(element, "::after");
			return { border: style.borderTopStyle, inner: style.outlineStyle };
		});
		await page.getByRole("button", { name: "Controls" }).click();
		const background = (name: string): Promise<string> =>
			page.getByRole("button", { name, exact: true }).evaluate((element) => getComputedStyle(element).backgroundColor);
		const [chosen, other] = [await background("Mouse"), await background("Touch")];
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto("/about");
		await page.getByRole("link", { name: "How it is built" }).click();
		const current = page.getByRole("link", { name: "How it is built" });
		await expect(current).toHaveAttribute("aria-current", "location");
		const decoration = await current.evaluate((element) => getComputedStyle(element).textDecorationLine);

		expect(ring).toEqual({ border: "solid", inner: "solid" });
		expect(chosen).not.toBe(other);
		expect(decoration).toContain("underline");
	});
});
