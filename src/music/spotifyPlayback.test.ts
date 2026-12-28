import { describe, expect, it } from "vitest";
import type { SpotifyPlaybackUpdate } from "@/types/Spotify";
import { isSpotifyPreview, type PlayingReport, spotifyTrackEnded } from "./spotifyPlayback";

const duration = 200_000;

function playingAt(position: number, length = duration): SpotifyPlaybackUpdate["data"] {
	return { isPaused: false, isBuffering: false, duration: length, position };
}

function pausedAt(position: number): SpotifyPlaybackUpdate["data"] {
	return { isPaused: true, isBuffering: false, duration, position };
}

const now = 50_000;

function lastPlayed(position: number, secondsAgo = 0.5): PlayingReport {
	return { position, at: now - secondsAgo * 1000 };
}

describe("spotifyTrackEnded", () => {
	it("treats a full track stopping at its end as the end", () => {
		expect(spotifyTrackEnded(pausedAt(duration - 100), lastPlayed(duration - 600), now)).toBe(true);
	});

	it("treats a preview reaching its end as the end, although it does not pause", () => {
		expect(spotifyTrackEnded(playingAt(24_777, 24_777), lastPlayed(24_401), now)).toBe(true);
	});

	it("treats a jump back to the start straight after playing into the end as its end", () => {
		expect(spotifyTrackEnded(pausedAt(0), lastPlayed(duration - 1200), now)).toBe(true);
	});

	it("treats a jump back to the start soon after stopping a little short of the end as its end", () => {
		expect(spotifyTrackEnded(pausedAt(0), lastPlayed(duration - 1500, 1), now)).toBe(true);
	});

	it("does not treat a pause pressed just before the end as the end", () => {
		expect(spotifyTrackEnded(pausedAt(duration - 1000), lastPlayed(duration - 1400), now)).toBe(false);
	});

	it("does not treat a seek to the start while paused near the end as the end", () => {
		expect(spotifyTrackEnded(pausedAt(0), lastPlayed(duration - 2000, 5), now)).toBe(false);
	});

	it("does not treat a jump back to the start from part way through as the end", () => {
		expect(spotifyTrackEnded(pausedAt(0), lastPlayed(90_000), now)).toBe(false);
	});

	it("does not treat a jump back to the start before anything played as the end", () => {
		expect(spotifyTrackEnded(pausedAt(0), null, now)).toBe(false);
	});

	it("does not treat a pause part way through as the end", () => {
		expect(spotifyTrackEnded(pausedAt(90_000), lastPlayed(89_500), now)).toBe(false);
	});

	it("does not treat playback near the end as the end", () => {
		expect(spotifyTrackEnded(playingAt(duration - 400), lastPlayed(duration - 900), now)).toBe(false);
	});
});

describe("isSpotifyPreview", () => {
	it("recognises a preview by its length", () => {
		expect(isSpotifyPreview({ isPaused: false, isBuffering: false, duration: 24_777, position: 0 })).toBe(true);
	});

	it("treats a full-length track as the full track", () => {
		expect(isSpotifyPreview({ isPaused: false, isBuffering: false, duration: 290_201, position: 0 })).toBe(false);
	});

	it("waits for Spotify to know the length", () => {
		expect(isSpotifyPreview({ isPaused: true, isBuffering: true, duration: 0, position: 0 })).toBe(false);
	});
});
