import type { Page } from "@playwright/test";
import { expect, handoverTrack, seedMusic, test } from "./fixtures";

const tappable = "<!doctype html><button style='width: 100vw; height: 100vh'>Play</button>";

// Stands in for Spotify's iframe API with a frame that only takes focus, so the test needs no network.
const spotifyApi = `window.onSpotifyIframeApiReady({
	createController(element, options, callback) {
		const frame = document.createElement("iframe");
		frame.title = "Spotify stand-in";
		frame.src = "https://open.spotify.com/embed/stand-in";
		frame.style.cssText = "display: block; width: 100%; height: 80px; border: 0";
		element.replaceWith(frame);
		const ignore = () => undefined;
		callback({ play: ignore, pause: ignore, resume: ignore, seek: ignore, destroy: () => frame.remove(), addListener: ignore });
	},
});`;

// Returns the track whose Bandcamp player the test taps.
async function openTrackListAfterPreviews(page: Page): Promise<string> {
	const track = handoverTrack();
	// Registered first, so the stand-ins below take precedence and anything else outside the site is refused.
	await page.route((url) => url.hostname !== "localhost", (route) => route.abort());
	await page.route(
		"https://open.spotify.com/embed/iframe-api/v1",
		(route) => route.fulfill({ contentType: "text/javascript", body: spotifyApi }),
	);
	await page.route(
		/open\.spotify\.com\/embed\/stand-in|bandcamp\.com\/EmbeddedPlayer/,
		(route) => route.fulfill({ contentType: "text/html", body: tappable }),
	);
	await seedMusic(page, { selectedTrackId: track.id, volume: 0.6, foundTrackIds: [track.id], unseenTrackIds: [], spotifyPreview: true });
	await page.goto("/credits");
	await page.getByRole("button", { name: "Track list" }).tap();
	return track.title;
}

// Bandcamp's player reports nothing, so the site sees a press only as focus moving into its frame. These run in WebKit
// as an iPhone, because Safari is where that is least certain.
test.describe("Bandcamp on an iPhone", () => {
	test("hands over to Bandcamp when its player is tapped", async ({ page }) => {
		const title = await openTrackListAfterPreviews(page);
		const spotify = page.getByRole("group", { name: "Spotify player" });
		await expect(spotify.locator("iframe")).toBeVisible();

		await page.locator(`iframe[title='Bandcamp player: ${title}']`).tap();

		await expect(spotify).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
	});

	test("hands over to Bandcamp when its player is tapped straight after Spotify's", async ({ page }) => {
		const title = await openTrackListAfterPreviews(page);
		const spotify = page.getByRole("group", { name: "Spotify player" });
		await spotify.locator("iframe").tap();

		await page.locator(`iframe[title='Bandcamp player: ${title}']`).tap();

		await expect(spotify).toHaveCount(0);
		await expect(page.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
	});
});
