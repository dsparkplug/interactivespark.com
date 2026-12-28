import type { SpotifyIframeApi } from "@/types/Spotify";
import { inMilliseconds, musicSettings } from "./musicSettings";

const apiUrl = "https://open.spotify.com/embed/iframe-api/v1";
const apiScriptId = "spotify-iframeapi-script";

let api: SpotifyIframeApi | null = null;
let pending: Promise<SpotifyIframeApi> | null = null;
let attempts = 0;
let waiting: ((ready: SpotifyIframeApi) => void) | null = null;

// Spotify's API script announces itself once, to whichever handler is installed when it arrives, and keeps no other
// reference to the API. This handler therefore stays installed and keeps the API, even if it arrives after the attempt
// that asked for it gave up.
function handleReady(ready: SpotifyIframeApi): void {
	api = ready;
	waiting?.(ready);
}

// Spotify's loader runs once a page: it sets SpotifyIframeConfig.loading, adds the API script, and does nothing while
// the flag is set. A retry after a blocked API script undoes both, so the loader fetches the script again. If Spotify
// changes these details, the retry fails as it would have anyway.
function forgetEarlierLoad(): void {
	if (window.SpotifyIframeConfig)
		delete window.SpotifyIframeConfig.loading;
	document.getElementById(apiScriptId)?.remove();
}

// Loaded on first use, so visitors who never choose a Spotify track never contact Spotify. A script that loads but
// never announces the API counts as a failure after a while, and a failure lets the next call try again.
export function loadSpotifyApi(timeoutMs = inMilliseconds(musicSettings.spotifyLoadTimeout)): Promise<SpotifyIframeApi> {
	if (api)
		return Promise.resolve(api);

	pending ??= load(timeoutMs);
	return pending;
}

function load(timeoutMs: number): Promise<SpotifyIframeApi> {
	const attempt = ++attempts;
	if (attempt > 1)
		forgetEarlierLoad();
	return new Promise((resolve, reject) => {
		const script = document.createElement("script");
		const settle = (): boolean => {
			if (attempt !== attempts || waiting === null)
				return false;

			clearTimeout(timer);
			waiting = null;
			pending = null;
			return true;
		};
		const fail = (): void => {
			if (!settle())
				return;

			script.remove();
			reject(new Error("The Spotify embed API failed to load."));
		};
		const timer = setTimeout(fail, timeoutMs);
		waiting = (ready) => {
			if (settle())
				resolve(ready);
		};
		window.onSpotifyIframeApiReady = handleReady;
		script.src = apiUrl;
		script.async = true;
		script.onerror = fail;
		document.head.append(script);
	});
}
