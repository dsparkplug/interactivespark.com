import { analyticsLimits } from "../analytics/analyticsLimits";
import playlist from "./playlist.json" with { type: "json" };

// Shared by the browser, the Pages Function and the end-to-end tests, so it imports by relative path only, names the
// JSON type for Node, and imports nothing that bundles audio.

// The tunes that ship with the site. Their ids appear in the usage statistics, so they never change.
export const fileTunes = {
	"only-shadow": { title: "Only Shadow", artist: "Dave Sparks" },
	"thief-of-voices": { title: "Thief of Voices", artist: "Dave Sparks" },
	"night-ride": { title: "Night Ride through the Forest", artist: "Dave Sparks" },
	"moonlit-trees": { title: "Moonlit Trees", artist: "Dave Sparks" },
} as const;

function tuneLabel(artist: string, title: string): string {
	return `${artist} – ${title}`.slice(0, analyticsLimits.labelLength);
}

export type FileTuneId = keyof typeof fileTunes;

function isFileTune(id: string): id is FileTuneId {
	return Object.hasOwn(fileTunes, id);
}

export const fileTuneIds: readonly FileTuneId[] = Object.keys(fileTunes).filter(isFileTune);

export function spotifyTrackId(spotifyId: string): string {
	return `spotify-${spotifyId}`;
}

// The label a published tune is stored under in the usage statistics, or undefined for an id the site never published.
// The analytics server stores this rather than the label a browser sends, so a forged request cannot name a tune.
export function publishedTuneLabel(id: string): string | undefined {
	if (isFileTune(id))
		return tuneLabel(fileTunes[id].artist, fileTunes[id].title);

	const track = playlist.tracks.find((entry) => spotifyTrackId(entry.spotifyId) === id);
	return track ? tuneLabel(track.artist, track.title) : undefined;
}
