// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpotifyIframeApi } from "@/types/Spotify";

type Load = (timeoutMs?: number) => Promise<SpotifyIframeApi>;

function scripts(): HTMLScriptElement[] {
	return [...document.head.querySelectorAll("script")];
}

function announce(api: SpotifyIframeApi): void {
	window.onSpotifyIframeApiReady?.(api);
}

describe("loadSpotifyApi", () => {
	let loadSpotifyApi: Load;
	const api: SpotifyIframeApi = { createController: vi.fn() };

	beforeEach(async () => {
		vi.useFakeTimers();
		vi.resetModules();
		({ loadSpotifyApi } = await import("./spotifyApi"));
	});

	afterEach(() => {
		document.head.replaceChildren();
		delete window.onSpotifyIframeApiReady;
		delete window.SpotifyIframeConfig;
	});

	it("gives up when the script loads but never announces the API, and tries again on the next call", async () => {
		const first = loadSpotifyApi(1000);

		vi.advanceTimersByTime(1000);

		await expect(first).rejects.toThrow(/failed to load/);
		expect(scripts()).toHaveLength(0);
		void loadSpotifyApi(1000).catch(() => undefined);
		expect(scripts()).toHaveLength(1);
		vi.advanceTimersByTime(1000);
	});

	it("resolves with the API once Spotify announces it", async () => {
		const loading = loadSpotifyApi(1000);

		announce(api);

		await expect(loading).resolves.toBe(api);
	});

	it("keeps an API announced after its attempt gave up, and hands it to the next call without loading again", async () => {
		const first = loadSpotifyApi(1000);
		vi.advanceTimersByTime(1000);
		await expect(first).rejects.toThrow(/failed to load/);

		announce(api);

		await expect(loadSpotifyApi(1000)).resolves.toBe(api);
		expect(scripts()).toHaveLength(0);
	});

	it("ignores a late failure of an earlier attempt", async () => {
		const first = loadSpotifyApi(1000);
		const firstScript = scripts()[0];
		vi.advanceTimersByTime(1000);
		await expect(first).rejects.toThrow(/failed to load/);
		const second = loadSpotifyApi(1000);

		firstScript?.dispatchEvent(new Event("error"));

		expect(loadSpotifyApi(1000)).toBe(second);
		expect(scripts()).toHaveLength(1);
		announce(api);
		await expect(second).resolves.toBe(api);
	});

	it("lets Spotify's loader run again on a retry, undoing what its earlier run left", async () => {
		const first = loadSpotifyApi(1000);
		window.SpotifyIframeConfig = { loading: 1 };
		const apiScript = document.createElement("script");
		apiScript.id = "spotify-iframeapi-script";
		document.head.append(apiScript);
		vi.advanceTimersByTime(1000);
		await expect(first).rejects.toThrow(/failed to load/);

		void loadSpotifyApi(1000).catch(() => undefined);

		expect(window.SpotifyIframeConfig.loading).toBeUndefined();
		expect(document.getElementById("spotify-iframeapi-script")).toBeNull();
		vi.advanceTimersByTime(1000);
	});
});
