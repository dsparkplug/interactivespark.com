import bandcamp from "../music/bandcamp.json" with { type: "json" };
import playlist from "../music/playlist.json" with { type: "json" };
import type { BandcampCopy } from "../types/Music";

export interface TrackWithCopy {
	spotifyId: string;
	title: string;
	copy: BandcampCopy;
}

const copies = bandcamp as Record<string, BandcampCopy | null>;

// The first playlist track with a Bandcamp copy, for the tests that hand over between the two players. It is looked up
// rather than named, so a playlist refresh that leaves none fails only those tests. The end-to-end tests use it too, so
// it reads the two files rather than the catalogue, which bundles audio.
export function firstTrackWithCopy(): TrackWithCopy {
	for (const { spotifyId, title } of playlist.tracks) {
		const copy = copies[spotifyId];
		if (copy)
			return { spotifyId, title, copy };
	}
	throw new Error("No track in the playlist has a Bandcamp copy.");
}
