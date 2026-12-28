import { defineConfig, devices } from "@playwright/test";

// Another project or copy of this one may already be serving on the default port. Reusing its server would test the
// wrong build, so a busy port fails the run instead; set E2E_PORT to run beside it.
const port = Number(process.env["E2E_PORT"] ?? 4173);
const onCi = Boolean(process.env["CI"]);

export default defineConfig({
	testDir: "./e2e",
	fullyParallel: true,
	// Headless runs render in software, which spreads each browser across every core (see "Software rendering" in
	// docs/conventions/TESTING.md). Four workers starve each other of frames for seconds at a time, even on a fast
	// desktop, and two do the same on GitHub's machines, which have four threads.
	workers: onCi ? 1 : 2,
	// An interaction test may wait up to 60 s for the first frames and another 15 s for each thing it checks, so the
	// whole test needs longer than the default 30 s or it times out before the waits have run their course.
	timeout: 120_000,
	// Rendering the forest in software can hold up the page's main thread for several seconds, so every assertion
	// waits up to 15 s rather than the default 5 s.
	expect: { timeout: 15_000 },
	forbidOnly: true,
	retries: onCi ? 1 : 0,
	reporter: onCi ? [["github"], ["html", { open: "never" }]] : "list",
	use: {
		baseURL: `http://localhost:${port}`,
		trace: "retain-on-failure",
		launchOptions: {
			args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
		},
	},
	// A test tagged @desktop or @mobile runs on that device only, and an untagged test runs on both.
	projects: [
		{
			name: "desktop",
			use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
			grepInvert: /@mobile/,
			testIgnore: /iphone\.spec\.ts/,
		},
		{
			name: "mobile",
			use: { ...devices["Pixel 7"] },
			grepInvert: /@desktop/,
			testIgnore: /iphone\.spec\.ts/,
		},
		// WebKit as an iPhone, for the few behaviours where Safari may differ. The SwiftShader flags above are Chromium's.
		{
			name: "iphone",
			use: { ...devices["iPhone 15"], launchOptions: {} },
			testMatch: /iphone\.spec\.ts/,
		},
	],
	webServer: {
		command: `bunx vite build && bunx vite preview --port ${port} --strictPort`,
		url: `http://localhost:${port}`,
		reuseExistingServer: false,
		timeout: 180_000,
	},
});
