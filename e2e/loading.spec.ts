import { expect, sparseForest, test } from "./fixtures";

// Test mode skips the loading screen, so this loads the forest without it and lets every model and texture arrive.
// The maximum wait is raised so that only finished loading, not the timeout, can lift the screen.
const lightForest = {
	...sparseForest,
	ui: { loadingMaxWait: 300 },
};
// Behind the screen every model and texture downloads and every discovery's shaders compile. In software rendering,
// with another browser drawing beside it, that takes 25 to 35 seconds on a desktop and over a minute on four threads.
const loadingAllowance = 120_000;
const url = `/?seed=1&renderer=webgl&quality=low&config=${encodeURIComponent(JSON.stringify(lightForest))}`;

test("covers the forest with a loading screen until its models and textures have loaded", { tag: "@desktop" }, async ({ page, baseURL }) => {
	// Loading does not depend on the device.
	test.setTimeout(loadingAllowance + 15_000);
	const splash = page.getByRole("progressbar", { name: "Loading the forest" });
	// A model or texture that fails to download or decode still counts as settled, so the screen would lift on time
	// and that discovery would never appear. The fixtures fail the test on its warning, and this catches the response.
	const failures: string[] = [];
	page.on("response", (response) => {
		if (baseURL && response.url().startsWith(baseURL) && response.status() >= 400)
			failures.push(`${response.status()} ${response.url()}`);
	});

	await page.goto(url);

	await expect(splash).toBeVisible();
	// The corner buttons and site links stay usable over the screen, so settings can be chosen before the forest appears.
	const controls = [
		page.getByRole("button", { name: "Controls", exact: true }),
		page.getByRole("button", { name: "Comfort", exact: true }),
		page.getByRole("link", { name: "About" }),
		page.getByRole("link", { name: "Contact" }),
	];
	for (const control of controls) {
		const onTop = await control.evaluate((element) => {
			const box = element.getBoundingClientRect();
			return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
		});
		expect(onTop).toBe(true);
	}
	await expect(splash).toBeHidden({ timeout: loadingAllowance });
	await expect(page.getByRole("heading", { name: "Interactive Spark" })).toBeVisible();
	await expect(page.locator("[data-renderer]")).toHaveAttribute("data-renderer", "webgl");
	expect(failures).toEqual([]);
});
