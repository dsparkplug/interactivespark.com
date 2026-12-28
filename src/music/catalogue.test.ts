import { describe, expect, it } from "vitest";
import { type SpotifyTrack, TrackSource } from "@/types/Music";
import bandcamp from "./bandcamp.json";
import {
	bandcampOffer,
	bandcampSchema,
	catalogue,
	defaultTrack,
	findableTracks,
	firstNonAiTrack,
	fullTrackSource,
	hiddenTracks,
	isAllowed,
	isAvailable,
	playableTracks,
	playbackSource,
} from "./catalogue";
import values from "./music.json";
import { musicSettingsSchema } from "./musicSettings";
import playlist from "./playlist.json";
import { playlistSchema } from "./playlistSchema";
import { fileTuneIds, spotifyTrackId } from "./tuneLabels";

describe("catalogue", () => {
	it("has exactly one unlocked track, first in the list", () => {
		const unlocked = catalogue.filter((track) => !track.locked);

		expect(unlocked).toEqual([defaultTrack]);
		expect(catalogue[0]).toBe(defaultTrack);
	});

	it("lists the shipped tunes first, in their published order, then the playlist", () => {
		const ids = catalogue.map((track) => track.id);
		const playlistIds = playlist.tracks.map((track) => spotifyTrackId(track.spotifyId));

		expect(ids).toEqual([...fileTuneIds, ...playlistIds]);
	});

	it("validates the imported Spotify playlist", () => {
		expect(playlistSchema.safeParse(playlist).success).toBe(true);
	});

	it("validates the Bandcamp copies and matches each one to a playlist track", () => {
		const spotifyIds = playlist.tracks.map((track) => track.spotifyId);

		expect(bandcampSchema.safeParse(bandcamp).success).toBe(true);
		expect(Object.keys(bandcamp).filter((id) => !spotifyIds.includes(id))).toEqual([]);
	});

	it("gives every track a unique id", () => {
		const ids = catalogue.map((track) => track.id);

		expect(new Set(ids).size).toBe(ids.length);
	});

	it("gives every track a source that matches its kind", () => {
		for (const track of catalogue) {
			if (track.source === TrackSource.Spotify)
				expect(track.spotifyId).toMatch(/^[A-Za-z0-9]{22}$/);
			else
				expect(track.src).not.toBe("");
		}
	});

	it("treats a found locked track as available rather than hidden", () => {
		const [firstLocked] = hiddenTracks([]);
		const id = firstLocked?.id ?? "";

		expect(firstLocked).toBeDefined();
		expect(firstLocked && isAvailable(firstLocked, [id])).toBe(true);
		expect(hiddenTracks([id])).not.toContain(firstLocked);
	});
});

describe("Bandcamp copies", () => {
	const spotifyTracks = catalogue.filter((track) => track.source === TrackSource.Spotify);
	const withCopy = spotifyTracks.find((track) => track.bandcamp);
	const withoutCopy = spotifyTracks.find((track) => !track.bandcamp);

	function required(track: SpotifyTrack | undefined): SpotifyTrack {
		if (!track)
			throw new Error("The catalogue needs Spotify tracks with and without a Bandcamp copy.");
		return track;
	}

	it("offers a track's Bandcamp copy only once Spotify plays previews", () => {
		expect(bandcampOffer(required(withCopy), false, false)).toBeUndefined();
		expect(bandcampOffer(required(withCopy), true, false)).toBe(required(withCopy).bandcamp);
	});

	it("keeps offering an active Bandcamp player after Spotify stops playing previews", () => {
		expect(bandcampOffer(required(withCopy), false, true)).toBe(required(withCopy).bandcamp);
	});

	it("offers nothing for an mp3 or a track without a Bandcamp copy", () => {
		expect(bandcampOffer(defaultTrack, true, false)).toBeUndefined();
		expect(bandcampOffer(required(withoutCopy), true, false)).toBeUndefined();
	});

	it("plays a track from Bandcamp only once its Bandcamp player is active", () => {
		const track = required(withCopy);

		expect(playbackSource(track, false)).toBe(TrackSource.Spotify);
		expect(playbackSource(track, true)).toBe(TrackSource.Bandcamp);
		expect(playbackSource(defaultTrack, true)).toBe(TrackSource.File);
	});

	it("lists a track under Bandcamp only once Spotify plays previews and Bandcamp has a copy", () => {
		expect(fullTrackSource(required(withCopy), false)).toBe(TrackSource.Spotify);
		expect(fullTrackSource(required(withCopy), true)).toBe(TrackSource.Bandcamp);
		expect(fullTrackSource(required(withoutCopy), true)).toBe(TrackSource.Spotify);
		expect(fullTrackSource(defaultTrack, true)).toBe(TrackSource.File);
	});
});

describe("Feck Off AI mode", () => {
	it("marks every shipped tune as AI-generated", () => {
		const files = catalogue.filter((track) => track.source === TrackSource.File);

		expect(files.map((track) => track.aiGenerated)).toEqual(fileTuneIds.map(() => true));
	});

	it("marks a playlist track as AI-generated only when the playlist says so", () => {
		const marks = playlistSchema.parse(playlist).tracks.map((track) => track.aiGenerated ?? false);

		const spotify = catalogue.filter((track) => track.source === TrackSource.Spotify);

		expect(spotify.map((track) => track.aiGenerated)).toEqual(marks);
	});

	it("gives the first playlist track as the first that is not AI-generated", () => {
		expect(firstNonAiTrack.aiGenerated).toBe(false);
		expect(firstNonAiTrack.id).toBe(spotifyTrackId(playlist.tracks[0]?.spotifyId ?? ""));
	});

	it("allows an AI-generated track only while Feck Off AI mode is off", () => {
		expect(isAllowed(defaultTrack, false)).toBe(true);
		expect(isAllowed(defaultTrack, true)).toBe(false);
		expect(isAllowed(firstNonAiTrack, true)).toBe(true);
	});

	it("leaves AI-generated tracks out of those that can be played or found while Feck Off AI mode is on", () => {
		expect(playableTracks([], true)).toEqual([]);
		expect(findableTracks([], true).some((track) => track.aiGenerated)).toBe(false);
		expect(findableTracks([], false)).toEqual(hiddenTracks([]));
	});
});

describe("musicSettings", () => {
	it("validates the music settings file", () => {
		expect(musicSettingsSchema.safeParse(values).success).toBe(true);
	});
});
