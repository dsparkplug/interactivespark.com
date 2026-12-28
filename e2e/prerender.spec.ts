import { expect, test } from "./fixtures";

// Crawlers and link previews that run no scripts see only the HTML the build writes for each page.
test.describe("without JavaScript", { tag: "@desktop" }, () => {
	test.use({ javaScriptEnabled: false });

	test("shows a content page's headings, text and links", async ({ page }) => {
		await page.goto("/forest-life");

		await expect(page.getByRole("heading", { name: "Forest Life", level: 1 })).toBeVisible();
		await expect(page.getByRole("heading", { name: "Eastern grey kangaroo" })).toBeVisible();
		await expect(page.getByRole("link", { name: "About this site" })).toHaveAttribute("href", "/about");
	});

	test("keeps every shelter story on the page, folded away", async ({ page }) => {
		await page.goto("/bus-shelter-stories");

		await expect(page.locator("details", { hasText: "Still out there in the forest" })).toHaveCount(4);
		await expect(page.getByText("The Brindabella Yowie")).toBeAttached();
	});

	test("names the site on the home page", async ({ page }) => {
		await page.goto("/");

		await expect(page.getByRole("heading", { name: "Interactive Spark", level: 1 })).toBeVisible();
		await expect(page.getByText(/^A night ride through an Australian eucalypt forest/)).toBeVisible();
		await expect(page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
	});
});

test("replaces the prerendered page with the app's own, leaving one copy", { tag: "@desktop" }, async ({ page }) => {
	await page.goto("/forest-life");

	await expect(page.getByRole("button", { name: "Play music" })).toBeVisible();
	await expect(page.getByRole("heading", { name: "Forest Life", level: 1 })).toHaveCount(1);
});
