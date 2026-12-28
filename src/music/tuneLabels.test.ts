import { describe, expect, it } from "vitest";
import { analyticsLimits } from "../analytics/analyticsLimits";
import playlist from "./playlist.json";
import { fileTunes, publishedTuneLabel, spotifyTrackId } from "./tuneLabels";

describe("publishedTuneLabel", () => {
	it("labels a shipped tune by its artist and title", () => {
		const tune = fileTunes["night-ride"];

		expect(publishedTuneLabel("night-ride")).toBe(`${tune.artist} – ${tune.title}`);
	});

	it("labels a playlist track found by its Spotify track id", () => {
		const [track] = playlist.tracks;

		expect(track).toBeDefined();
		expect(publishedTuneLabel(spotifyTrackId(track?.spotifyId ?? ""))).toBe(`${track?.artist} – ${track?.title}`.slice(0, analyticsLimits.labelLength));
	});

	it("gives no label for an id the site never published", () => {
		expect(publishedTuneLabel("spotify-unknown")).toBeUndefined();
		expect(publishedTuneLabel(playlist.tracks[0]?.spotifyId ?? "")).toBeUndefined();
	});
});
