import type { Page } from "@playwright/test";
import defaults from "../src/experience/config/experience.json" with { type: "json" };
import { DiscoveryOrigin, DiscoveryType } from "../src/experience/types/Discovery";
import { MovementState } from "../src/experience/types/MovementState";
import type { SimulationSnapshot } from "../src/experience/types/SimulationSnapshot";
import { fileTunes } from "../src/music/tuneLabels";
import { comfortStorage, discoveryTallyStorage } from "../src/storage/storageKeys";
import { partsInOrder } from "../src/test/patterns";
import { MotionPreference } from "../src/types/MotionPreference";
import {
	accessibilityViolations,
	expect,
	handoverTrack,
	seedMusic,
	showStaticScene,
	sparseForest,
	test,
	waitForFrames,
} from "./fixtures";

const homeUrl = "/?seed=1&test&renderer=webgl";
const onlyShadow: keyof typeof fileTunes = "only-shadow";
const thiefOfVoices: keyof typeof fileTunes = "thief-of-voices";

// Interaction tests use short pauses as well as a sparse forest. The behaviour under test does not depend on density.
const leanForest = {
	...sparseForest,
	movement: { shortPause: 0.15, mediumPause: 0.3, longPause: 0.6 },
	textures: { enabled: false },
};
// The lean forest at low quality, with the given settings changed.
function forestUrl(overrides: object = {}): string {
	return `${homeUrl}&quality=low&config=${encodeURIComponent(JSON.stringify({ ...leanForest, ...overrides }))}`;
}

// The desktop viewport is 1280 by 800. The trail ahead projects just below the centre of the screen, and the right
// edge points well away from it.
const onTrack = { x: 640, y: 450 };
const awayFromTrack = { x: 1200, y: 440 };

// Reads one value from the simulation's test snapshot, or the fallback before the forest has started.
async function read<T>(page: Page, pick: (snapshot: SimulationSnapshot) => T, fallback: T): Promise<T> {
	const snapshot = await page.evaluate(() => window.__sparkTest?.simulation);
	return snapshot ? pick(snapshot) : fallback;
}

async function navigateInApp(page: Page, path: string): Promise<void> {
	await page.evaluate((to) => {
		window.history.pushState({}, "", to);
		window.dispatchEvent(new PopStateEvent("popstate"));
	}, path);
}

async function pointDownTrack(page: Page): Promise<void> {
	for (let i = 0; i < 4; i++)
		await page.mouse.move(onTrack.x + 12 * Math.sin(i * 1.7), onTrack.y + 8 * Math.cos(i * 1.3), { steps: 2 });
}

// A few stretches of the trail have nowhere for a discovery to stand, and slow frames at full speed can carry the
// traveller to one before the test turns away. A test that pauses for a discovery travels slowly and pauses near the
// start. The pointer rests on the trail while it waits, so the traveller must not come to rest by itself.
const slowTravel = { travel: { maxSpeed: 2, restDelay: 30 } };

// The torch widens while the forest waits at rest during loading, and a pause discovery is placed just beside the
// moving beam, so the traveller goes on until the beam has narrowed again before turning away.
async function travelThenPause(page: Page): Promise<void> {
	await page.mouse.move(onTrack.x, onTrack.y);
	await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0), { intervals: [100] }).toBeGreaterThan(0.2);
	const beamAngle = (snapshot: SimulationSnapshot): number => snapshot.light.beamAngle;
	await expect.poll(() => read(page, beamAngle, Number.POSITIVE_INFINITY), { intervals: [100] })
		.toBeLessThan(defaults.light.beamAngle.moving + 1);
	await page.mouse.move(awayFromTrack.x, awayFromTrack.y);
}

const fallbackMessage = "This browser can't show the interactive forest.";

// Neither a failure nor its cause depends on the device, so these run on the desktop project only.
test.describe("failure", () => {
	test("shows the static scene when the browser has no WebGL2 or WebGPU", { tag: "@desktop" }, async ({ page }) => {
		await showStaticScene(page);

		await page.goto(homeUrl);

		await expect(page.locator("[data-renderer]")).toHaveAttribute("data-renderer", "fallback");
		await expect(page.getByText(fallbackMessage)).toBeVisible();
		await expect(page.locator("canvas")).toHaveCount(0);
	});

	test("shows the static scene when the renderer fails to start", { tag: "@desktop" }, async ({ page }) => {
		// The support check only asks whether a canvas that is not on the page has a context; the forest's own canvas,
		// which is on the page, then fails to get one.
		await page.addInitScript(() => {
			HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
				if (this.isConnected) {
					const dataset = document.documentElement.dataset;
					dataset["contextAttempts"] = String(Number(dataset["contextAttempts"] ?? 0) + 1);
					throw new Error("Context creation failed in the test.");
				}
				return { getExtension: () => null } as unknown as RenderingContext;
			} as typeof HTMLCanvasElement.prototype.getContext;
		});

		await page.goto(homeUrl);

		await expect(page.locator("[data-renderer]")).toHaveAttribute("data-renderer", "fallback");
		await expect(page.getByText(fallbackMessage)).toBeVisible();
		await expect(page.locator("html")).toHaveAttribute("data-context-attempts", /^[1-9]/);
	});

	test("shows the error page when the frame loop throws", { tag: "@desktop" }, async ({ page, pageErrors }) => {
		// Showing the error page unmounts the forest, which is slow in software rendering (see TESTING.md).
		await page.setViewportSize({ width: 320, height: 200 });
		await page.goto(forestUrl());
		await waitForFrames(page, 2);

		await page.evaluate(() => window.__sparkTest?.failNextFrame());

		await expect(page.getByRole("heading", { name: "Lost in the Dark" })).toBeVisible();
		await expect(page.getByText(fallbackMessage)).toHaveCount(0);
		await expect(page.locator("canvas")).toHaveCount(0);
		// React Three Fiber reports an error caught inside its own React root through reportError, once.
		expect(pageErrors.splice(0)).toEqual(["A frame-loop failure forced by a test."]);
	});
});

test.describe("smoke", () => {
	test("starts and initialises the renderer", async ({ page }) => {
		// Full quality in software can take over a minute on four threads.
		test.slow();
		await page.goto(homeUrl);

		await expect(page).toHaveTitle(/^Interactive Spark: /);
		await expect(page.getByRole("heading", { name: "Interactive Spark" })).toBeVisible();
		await expect(page.locator("[data-renderer]")).toHaveAttribute("data-renderer", "webgl");
		await expect(page.getByRole("application", { name: "Interactive forest" })).toBeVisible();
		await waitForFrames(page, 10);
	});

	test("shows the not-found page for an unknown address and links back to the forest", async ({ page }) => {
		await page.goto("/nowhere");
		await expect(page.getByRole("heading", { name: "Off the Trail" })).toBeVisible();
		await expect(page.locator("canvas")).toHaveCount(0);

		// Following the link would mount an unconfigured forest at full size; the routes unit test follows it instead.
		await expect(page.getByRole("link", { name: "Back to the forest" })).toHaveAttribute("href", "/");
	});

	test("serves the production security headers", { tag: "@desktop" }, async ({ request }) => {
		const response = await request.get("/credits");

		expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
		expect(response.headers()["x-content-type-options"]).toBe("nosniff");
	});

	test("survives repeatedly leaving and returning to the forest", { tag: "@desktop" }, async ({ page }) => {
		// Remounting does not depend on the device, and each unmount waits for the software renderer (see TESTING.md).
		// Drawing at full size doubles that wait on each pass, and this test is not about layout.
		await page.setViewportSize({ width: 320, height: 200 });
		await page.goto(forestUrl());

		for (let i = 0; i < 3; i++) {
			await waitForFrames(page, 2);
			await navigateInApp(page, "/elsewhere");
			await expect(page.locator("canvas")).toHaveCount(0);
			await page.goBack();
			await expect(page.locator("canvas")).toHaveCount(1);
		}
	});

	test("travels while the pointer is over the trail and widens the glow when it points away", { tag: "@desktop" }, async ({ page }) => {
		// The glow widens while the forest waits at rest during loading, so the moving radius is read once it has shrunk
		// back, with the pointer resting on the trail to keep the traveller moving.
		const glowRadius = (snapshot: SimulationSnapshot): number => snapshot.light.glowRadius;
		await page.goto(forestUrl({ travel: { restDelay: 30 } }));
		await waitForFrames(page, 5);

		await pointDownTrack(page);

		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(0.2);
		await expect.poll(() => read(page, glowRadius, Number.POSITIVE_INFINITY), { intervals: [100] })
			.toBeLessThan(defaults.light.glowRadius.moving + 0.1);
		const movingRadius = await read(page, glowRadius, 0);
		await page.mouse.move(awayFromTrack.x, awayFromTrack.y, { steps: 2 });
		await expect.poll(() => read(page, (snapshot) => snapshot.guide, undefined)).toBe(0);
		await expect.poll(() => read(page, (snapshot) => snapshot.movementState, undefined)).toBe(MovementState.LongPause);
		await expect.poll(() => read(page, glowRadius, 0)).toBeGreaterThan(movingRadius + 1);
	});

	test("reveals, names, announces and tallies a discovery when the light expands", { tag: "@desktop" }, async ({ page }) => {
		// A cue placed during travel would wait ahead to be passed and block the pause's own discovery. Whether one is
		// placed depends on how far a slow frame carries the traveller, so cues are off. The hint goes as soon as the
		// traveller moves, so the tally shows in its place. The tent lights itself and counts as found without the torch,
		// so it is left out. The pauses keep their usual lengths, because the beam widens so soon after the shortened ones
		// that the director rarely has time to place a discovery in the dark beside it. The card stays longer than usual,
		// because a slow frame can hold up the check.
		const eager = forestUrl({
			...slowTravel,
			movement: defaults.movement,
			ui: { hintDismissDistance: 0, discoveryCardSeconds: 15 },
			discoveries: {
				revealProbability: 1,
				cueProbability: 0,
				minimumInterval: 0,
				types: { [DiscoveryType.Tent]: { enabled: false } },
			},
		});
		const revealed = (snapshot: SimulationSnapshot): boolean | undefined => snapshot.discovery?.revealed;
		await page.goto(eager);
		await waitForFrames(page, 5);

		await travelThenPause(page);

		await expect.poll(() => read(page, revealed, undefined), { intervals: [100] }).toBe(false);
		await expect.poll(() => read(page, revealed, undefined)).toBe(true);
		await expect(page.getByText(/You have found/)).toBeVisible();
		await expect(page.getByRole("status")).not.toBeEmpty();
		await expect(page.getByRole("list", { name: "Discoveries found" }).getByRole("listitem")).toHaveText(/: 1$/);
		const saved = await page.evaluate(
			(key) => JSON.parse(localStorage.getItem(key) ?? "{}") as { state?: { counts?: object } },
			discoveryTallyStorage.key,
		);
		expect(Object.values(saved.state?.counts ?? {})).toEqual([1]);

		const note = await page.locator("[aria-hidden] p").filter({ hasText: /You have found/ }).locator("span").last().textContent();
		expect(note).toBeTruthy();
		await page.getByRole("button", { name: "Show recent cards" }).click();
		const recentCards = page.getByRole("region", { name: "Recent cards" });
		await expect(recentCards.getByRole("listitem")).toHaveCount(1);
		await expect(recentCards).toContainText(note ?? "");
		expect(await accessibilityViolations(page)).toEqual([]);
	});

	test("shows a discovery cue during travel and reveals it once the visitor points the torch at it", { tag: "@desktop" }, async ({ page }) => {
		// A cue counts as found once the torch lights all of its body, which the beam does when the visitor points at it
		// and the glide brings it within reach. The pointer follows the cue on screen as the camera moves.
		const cueing = forestUrl({ discoveries: { revealProbability: 0, cueProbability: 1, minimumInterval: 0 } });
		const promptly = { timeout: 30_000, intervals: [100] };
		await page.goto(cueing);
		await waitForFrames(page, 5);
		const bounds = await page.locator("[data-renderer]").boundingBox();
		if (!bounds)
			throw new Error("Expected the forest to be on the page.");

		await page.mouse.move(onTrack.x, onTrack.y);
		await expect.poll(() => read(page, (snapshot) => snapshot.discovery?.origin, undefined), promptly).toBe(DiscoveryOrigin.Travel);
		const cue = await read(page, (snapshot) => snapshot.discovery, undefined);
		const pointAtCue = async (): Promise<boolean | undefined> => {
			const now = await read(page, (snapshot) => snapshot.discovery, undefined);
			if (now?.screen) {
				await page.mouse.move(
					bounds.x + ((now.screen.x + 1) / 2) * bounds.width,
					bounds.y + ((1 - now.screen.y) / 2) * bounds.height,
				);
			}
			return now?.revealed;
		};

		expect(cue?.revealed).toBe(false);
		await expect.poll(pointAtCue, promptly).toBe(true);
		expect(await read(page, (snapshot) => snapshot.discovery?.origin, undefined)).toBe(DiscoveryOrigin.Travel);
	});

	test("coasts to a stop when the mouse leaves the window", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);
		await pointDownTrack(page);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 0)).toBeGreaterThan(0.5);

		await page.locator("[data-renderer]").dispatchEvent("pointerleave", { pointerType: "mouse" });
		const leavingSpeed = await read(page, (snapshot) => snapshot.travelSpeed, 0);

		await expect.poll(() => read(page, (snapshot) => snapshot.guide, undefined)).toBe(0);
		await expect.poll(() => read(page, (snapshot) => snapshot.movementState, undefined)).not.toBe(MovementState.Moving);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 1)).toBeLessThan(leavingSpeed * 0.5);
	});

	test("brakes to a stop while the mouse button is held, without a pulse", { tag: "@desktop" }, async ({ page }) => {
		const clickMaxDuration = 0.25;
		await page.goto(forestUrl({ input: { clickMaxDuration } }));
		await waitForFrames(page, 5);
		await pointDownTrack(page);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 0)).toBeGreaterThan(0.5);

		await page.mouse.down();
		const pressedAt = await page.evaluate(() => performance.now());

		await expect.poll(() => read(page, (snapshot) => snapshot.braking, undefined)).toBe(true);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 1)).toBeLessThan(0.01);
		// A slow frame can stop the traveller within a click's length, and releasing then would count as a click.
		await expect.poll(() => page.evaluate((since) => performance.now() - since, pressedAt)).toBeGreaterThan(clickMaxDuration * 1000);
		await page.mouse.up();
		await expect.poll(() => read(page, (snapshot) => snapshot.braking, undefined)).toBe(false);
		expect(await read(page, (snapshot) => snapshot.pulseCount, undefined)).toBe(0);
	});

	test("backs up along the trail when the mouse is dragged down while braking", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);
		await pointDownTrack(page);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(4);
		await page.mouse.down();
		await expect.poll(() => read(page, (snapshot) => snapshot.braking, undefined)).toBe(true);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 1)).toBeLessThan(0.01);
		const stopped = await read(page, (snapshot) => snapshot.travelDistance, 0);

		await page.mouse.move(onTrack.x, onTrack.y + 120, { steps: 2 });

		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 0)).toBeLessThan(0);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, Infinity)).toBeLessThan(stopped - 0.5);
		await page.mouse.up();
	});

	test("moves forward from a stop off the trail when the mouse is dragged up while braking", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);
		await pointDownTrack(page);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(4);
		await page.mouse.move(awayFromTrack.x, awayFromTrack.y, { steps: 2 });
		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 1)).toBeLessThan(0.01);
		const stopped = await read(page, (snapshot) => snapshot.travelDistance, 0);
		await page.mouse.down();
		await expect.poll(() => read(page, (snapshot) => snapshot.braking, undefined)).toBe(true);

		await page.mouse.move(awayFromTrack.x, awayFromTrack.y - 150, { steps: 2 });

		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 0)).toBeGreaterThan(0);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(stopped + 0.5);
		await page.mouse.up();
	});

	test("sends a pulse of light on click", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);

		await page.mouse.click(onTrack.x, onTrack.y);

		await expect.poll(() => read(page, (snapshot) => snapshot.pulseCount, 0)).toBeGreaterThan(0);
	});

	test("travels with the arrow keys", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);
		await page.locator("[data-renderer]").focus();

		// The guide starts over the trail, and moving down keeps it close enough to travel.
		await page.keyboard.down("ArrowDown");
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(0.05);
		await page.keyboard.up("ArrowDown");
	});

	test("rides and stops with single presses under easy movement", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl({ accessibility: { easyMovement: true } }));
		await waitForFrames(page, 2);
		await page.getByRole("application", { name: "Interactive forest" }).focus();

		await page.keyboard.press("ArrowUp");

		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(1);
		const stop = page.getByRole("button", { name: "Stop" });
		await stop.click();
		await expect.poll(() => read(page, (snapshot) => snapshot.riding, true)).toBe(false);
		await expect(page.getByRole("button", { name: "Ride" })).toBeVisible();
	});

	test("hands the keys back to the forest after the Ride button is pressed", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl({ accessibility: { easyMovement: true } }));
		await waitForFrames(page, 2);
		const ride = page.getByRole("button", { name: "Ride" });

		await ride.click();
		await page.keyboard.press("ArrowDown");
		const frames = await page.evaluate(() => window.__sparkTest?.frameCount ?? 0);
		await waitForFrames(page, frames + 3);

		await expect(page.getByRole("application", { name: "Interactive forest" })).toBeFocused();
		expect(await read(page, (snapshot) => snapshot.riding, true)).toBe(false);
		await expect(ride).toBeVisible();
	});

	test("passes the arrow keys to the forest from the buttons laid over it", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl({ accessibility: { easyMovement: true } }));
		await waitForFrames(page, 2);
		await page.getByRole("button", { name: "Comfort" }).focus();

		await page.keyboard.press("ArrowUp");

		await expect.poll(() => read(page, (snapshot) => snapshot.riding, false)).toBe(true);
		await expect(page.getByRole("application", { name: "Interactive forest" })).toBeFocused();
	});

	test("rides and stops with Enter on the Ride button, which keeps focus", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl({ accessibility: { easyMovement: true } }));
		await waitForFrames(page, 2);
		const ride = page.getByRole("button", { name: "Ride" });
		await ride.focus();

		await page.keyboard.press("Enter");
		await expect.poll(() => read(page, (snapshot) => snapshot.riding, false)).toBe(true);
		await page.keyboard.press("Enter");

		await expect.poll(() => read(page, (snapshot) => snapshot.riding, true)).toBe(false);
		await expect(ride).toBeFocused();
	});

	test("sends a pulse of light on tap", { tag: "@mobile" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 5);

		await page.locator("[data-renderer]").tap();

		await expect.poll(() => read(page, (snapshot) => snapshot.pulseCount, 0)).toBeGreaterThan(0);
	});

	test("drives forward and backs up along the trail with a two-finger drag", { tag: "@mobile" }, async ({ page }) => {
		const forest = page.locator("[data-renderer]");
		const finger = (type: string, pointerId: number, x: number, y: number): Promise<void> =>
			forest.dispatchEvent(type, { pointerType: "touch", pointerId, isPrimary: pointerId === 7, clientX: x, clientY: y });
		const viewport = page.viewportSize();
		if (!viewport)
			throw new Error("The mobile project sets a viewport size.");
		const centre = { x: viewport.width / 2, y: viewport.height / 2 };
		const fingers = async (type: string, y: number): Promise<void> => {
			await finger(type, 7, centre.x - 40, y);
			await finger(type, 8, centre.x + 40, y);
		};
		await page.goto(forestUrl());
		await waitForFrames(page, 5);
		await fingers("pointerdown", centre.y);

		await fingers("pointermove", centre.y - 200);

		await expect.poll(() => read(page, (snapshot) => snapshot.braking, undefined)).toBe(true);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0)).toBeGreaterThan(2);

		await fingers("pointermove", centre.y + 200);

		await expect.poll(() => read(page, (snapshot) => snapshot.travelSpeed, 0)).toBeLessThan(0);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance - snapshot.furthestDistance, 0)).toBeLessThan(-0.5);
		await fingers("pointerup", centre.y + 200);
	});

	test("applies reduced motion when the user prefers it", async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });

		await page.goto(homeUrl);

		await expect(page.locator("[data-renderer]")).toHaveAttribute("data-reduced-motion", "true");
		await expect.poll(() => page.evaluate(() => window.__sparkTest?.reducedMotion)).toBe(true);
	});

	test("follows the visitor's motion choice over the system's", { tag: "@desktop" }, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: "reduce" });
		const comfort = { state: { motion: MotionPreference.Full }, version: comfortStorage.version };
		const saved = { key: comfortStorage.key, value: JSON.stringify(comfort) };
		await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), saved);

		await page.goto(homeUrl);

		await expect(page.locator("html")).toHaveAttribute("data-reduced-motion", "false");
		await expect.poll(() => page.evaluate(() => window.__sparkTest?.reducedMotion)).toBe(false);
	});

	// Reduced motion removes jumps, which the trail builds once, so turning it on mid-visit builds a new forest.
	test("builds a new forest when reduced motion is turned on during a visit", { tag: "@desktop" }, async ({ page }) => {
		await page.goto(forestUrl());
		await waitForFrames(page, 2);
		await page.mouse.move(onTrack.x, onTrack.y);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, 0), { intervals: [100] }).toBeGreaterThan(2);
		await page.mouse.move(awayFromTrack.x, awayFromTrack.y);

		await page.emulateMedia({ reducedMotion: "reduce" });

		await expect.poll(() => page.evaluate(() => window.__sparkTest?.reducedMotion)).toBe(true);
		await expect.poll(() => read(page, (snapshot) => snapshot.travelDistance, Infinity)).toBeLessThan(1);
	});

	test("gives the overlay's controls targets at least 24 pixels high", { tag: "@desktop" }, async ({ page }) => {
		await showStaticScene(page);
		await page.goto(homeUrl);
		const controls = [
			page.getByRole("button", { name: "Controls" }),
			page.getByRole("button", { name: "Comfort" }),
			page.getByRole("link", { name: "About" }),
			page.getByRole("link", { name: "Contact" }),
		];

		const heights = await Promise.all(controls.map(async (control) => (await control.boundingBox())?.height ?? 0));

		for (const height of heights)
			expect(height).toBeGreaterThanOrEqual(24);
	});

	test("lets a long panel be reached and scrolled from the keyboard", { tag: "@desktop" }, async ({ page }) => {
		await showStaticScene(page);
		await page.setViewportSize({ width: 375, height: 480 });
		await page.goto(homeUrl);
		await page.getByRole("button", { name: "Controls" }).click();

		await page.keyboard.press("Tab");
		const panel = page.getByRole("region", { name: "Controls" });
		await expect(panel).toBeFocused();
		await page.keyboard.press("ArrowDown");

		await expect.poll(() => panel.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
	});

	test("fills the viewport without scrolling", async ({ page }) => {
		await page.goto(homeUrl);
		await expect(page.locator("canvas")).toHaveCount(1);

		const overflow = await page.evaluate(() => ({
			horizontal: document.documentElement.scrollWidth > window.innerWidth,
			vertical: document.documentElement.scrollHeight > window.innerHeight,
		}));

		expect(overflow).toEqual({ horizontal: false, vertical: false });
	});
});

test.describe("music", () => {
	// Rendering the forest in software can hold up the page for longer than a poll, and the player does not need it.
	const musicUrl = "/credits";

	test("loads silent and plays once the music icon is pressed", async ({ page }) => {
		await page.goto(musicUrl);
		const audio = page.locator("audio");
		expect(await audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);

		await page.getByRole("button", { name: "Play music" }).click();

		await expect(page.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
		await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
	});

	test("moves on to another found tune when one finishes", async ({ page }) => {
		await seedMusic(page, { selectedTrackId: onlyShadow, volume: 0.6, foundTrackIds: [thiefOfVoices], unseenTrackIds: [] });
		await page.goto(musicUrl);
		await page.getByRole("button", { name: "Play music" }).click();
		const audio = page.locator("audio");
		await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration || 0)).toBeGreaterThan(0);

		await audio.evaluate((element: HTMLAudioElement) => {
			element.currentTime = element.duration - 0.5;
		});

		await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.src)).toContain(thiefOfVoices);
		await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
		await expect(page.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
	});

	test("offers Bandcamp beside a Spotify preview and drops Spotify once Bandcamp is pressed", async ({ page }) => {
		let bandcampLoads = 0;
		await page.route(/bandcamp\.com\/EmbeddedPlayer/, (route) => {
			bandcampLoads++;
			return route.abort();
		});
		await page.route(/bcbits\.com|spotify\.com|scdn\.co/, (route) => route.abort());
		const recovery = handoverTrack();
		await seedMusic(page, {
			selectedTrackId: recovery.id,
			volume: 0.6,
			foundTrackIds: [recovery.id],
			unseenTrackIds: [],
			spotifyPreview: true,
		});
		await page.goto(musicUrl);
		const toggle = page.getByRole("button", { name: "Play music" });
		const player = page.locator(`iframe[title='Bandcamp player: ${recovery.title}']`);
		const spotify = page.getByRole("group", { name: "Spotify player" });

		await toggle.click();
		await expect(player).toHaveAttribute("src", recovery.bandcampUrl);
		await expect(spotify).toBeVisible();

		await player.click();
		await expect(spotify).toHaveCount(0);

		await page.getByRole("button", { name: "Track list" }).click();
		await toggle.click();
		await expect(spotify).toBeVisible();
		await expect(player).toBeVisible();
		await expect.poll(() => bandcampLoads).toBe(2);

		await page.getByRole("button", { name: "Track list" }).click();
		await expect(player).toHaveCount(0);
	});

	// Leaving the forest unmounts it, which waits for the software renderer (see TESTING.md), and this does not depend
	// on the device.
	test("keeps playing on the credits page", { tag: "@desktop" }, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 200 });
		await page.goto(forestUrl());
		await page.getByRole("button", { name: "Play music" }).click();

		await navigateInApp(page, "/credits");

		await expect(page.getByRole("heading", { name: "Credits" })).toBeVisible();
		await expect.poll(() => page.locator("audio").evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
	});

	test("unlocks a tune at a gramophone and plays it on a click", { tag: "@desktop" }, async ({ page }) => {
		test.setTimeout(150_000);
		// The placement rules leave few spots for a gramophone, and at some stops none, so ?place puts it beside the trail
		// at every stop instead. The torch still has to find it. The spark keeps its travelling distance, because a spark
		// resting close to the camera at the edge of the screen can leave the spot out of its reach.
		const musical = `${forestUrl({ ...slowTravel, spark: { stillDistance: defaults.spark.distance } })}&place=${DiscoveryType.Music}`;
		await page.goto(musical);
		await waitForFrames(page, 5);
		// Test mode lifts loading at once, and the gramophone can be placed only once its model has been drawn out of
		// sight. Models are drawn one at a time, the gramophone's last, which takes 25 to 31 s with two workers.
		const gramophoneLoaded = () => page.evaluate((type) => window.__sparkTest?.discoveryLoaded(type) ?? false, DiscoveryType.Music);
		await expect.poll(gramophoneLoaded, { timeout: 60_000 }).toBe(true);

		// A stop the light has finished widening at without finding the gramophone will not find it, so the traveller
		// goes on and pauses again.
		const isFound = (snapshot: SimulationSnapshot): boolean => snapshot.discovery?.revealed ?? false;
		const settled = (snapshot: SimulationSnapshot): boolean =>
			isFound(snapshot) || snapshot.light.beamAngle > defaults.light.beamAngle.longPause - 1;
		await expect(async () => {
			await travelThenPause(page);
			await expect.poll(() => read(page, settled, false)).toBe(true);
			expect(await read(page, isFound, false)).toBe(true);
		}).toPass({ timeout: 25_000 });
		expect(await read(page, (snapshot) => snapshot.discovery?.type, undefined)).toBe(DiscoveryType.Music);
		await expect(page.getByText(/New tune found/)).toContainText(fileTunes[thiefOfVoices].title);
		await expect(page.getByText("Click or press Enter to play it")).toBeVisible();

		const pulsesBefore = await read(page, (snapshot) => snapshot.pulseCount, 0);
		// The record player shows for a few seconds, which a busy software-rendered page can outlast between checks.
		await page.evaluate(() => {
			new MutationObserver(() => {
				window.sawDiscChange ||= document.body.textContent.includes("Now playing");
			}).observe(document.body, { childList: true, subtree: true });
		});
		await page.mouse.click(awayFromTrack.x, awayFromTrack.y);

		await expect.poll(() => page.evaluate(() => window.sawDiscChange ?? false)).toBe(true);
		await expect(page.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
		await expect(page.getByText(/New tune found/)).toHaveCount(0);
		expect(await read(page, (snapshot) => snapshot.pulseCount, 0)).toBe(pulsesBefore);
		await page.getByRole("button", { name: "Track list" }).click();
		await expect(page.getByRole("radio", { name: partsInOrder(fileTunes[thiefOfVoices].title) })).toBeChecked();
		await expect.poll(() => page.locator("audio").evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
	});
});
