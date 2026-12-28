import { z } from "zod/mini";
import { type BandcampCopy, type MusicTrack, type SpotifyTrack, TrackSource } from "@/types/Music";
import moonlitTrees from "./audio/moonlit-trees.mp3";
import nightRide from "./audio/night-ride-through-the-forest.mp3";
import onlyShadow from "./audio/only-shadow.mp3";
import thiefOfVoices from "./audio/thief-of-voices.mp3";
import bandcampValues from "./bandcamp.json";
import playlistValues from "./playlist.json";
import { playlistSchema, spotifyIdSchema } from "./playlistSchema";
import { type FileTuneId, fileTuneIds, fileTunes, spotifyTrackId } from "./tuneLabels";

const bandcampIdSchema = z.int().check(z.minimum(1));

// Keyed by Spotify id, so the copies survive a refresh of the playlist. A single has no album id, and null marks a track
// that was looked for and is not on Bandcamp.
export const bandcampSchema = z.record(spotifyIdSchema, z.nullable(z.strictObject({
	albumId: z.optional(bandcampIdSchema),
	trackId: bandcampIdSchema,
	url: z.url(),
})));

const fileTuneFiles: Record<FileTuneId, { credit: string; src: string; aiGenerated: boolean }> = {
	"only-shadow": { credit: "Generated with Suno (Pro plan), 25 October 2026", src: onlyShadow, aiGenerated: true },
	"thief-of-voices": { credit: "Generated with Suno (Pro plan), 27 October 2026", src: thiefOfVoices, aiGenerated: true },
	"night-ride": { credit: "Generated with Suno (Pro plan), 5 October 2026", src: nightRide, aiGenerated: true },
	"moonlit-trees": { credit: "Generated with Suno (Pro plan), 6 October 2026", src: moonlitTrees, aiGenerated: true },
};

// The first track plays by default. The rest are locked and unlock one per music discovery: the mp3s first in the order
// of `fileTunes`, then the Spotify playlist in random order. Usage statistics group plays by
// track id, so an id never changes once the track is published.
const fileTracks: readonly MusicTrack[] = fileTuneIds.map((id, index) => ({
	id,
	...fileTunes[id],
	...fileTuneFiles[id],
	source: TrackSource.File,
	locked: index > 0,
}));

const bandcampCopies = bandcampSchema.parse(bandcampValues);

const playlistTracks: readonly SpotifyTrack[] = playlistSchema.parse(playlistValues).tracks.map((track) => ({
	id: spotifyTrackId(track.spotifyId),
	title: track.title,
	artist: track.artist,
	credit: bandcampCopies[track.spotifyId] ? "Streamed from Spotify or Bandcamp" : "Streamed from Spotify",
	source: TrackSource.Spotify,
	spotifyId: track.spotifyId,
	bandcamp: bandcampCopies[track.spotifyId] ?? undefined,
	aiGenerated: track.aiGenerated ?? false,
	locked: true,
}));

export const catalogue: readonly MusicTrack[] = [...fileTracks, ...playlistTracks];

function findDefaultTrack(): MusicTrack {
	const track = catalogue.find((entry) => !entry.locked);
	if (!track)
		throw new Error("The music catalogue needs an unlocked default track.");
	return track;
}

export const defaultTrack = findDefaultTrack();

function findFirstNonAiTrack(): MusicTrack {
	const track = catalogue.find((entry) => !entry.aiGenerated);
	if (!track)
		throw new Error("The music catalogue needs a track that is not AI-generated, for Feck Off AI mode.");
	return track;
}

// The tune Feck Off AI mode gives a visitor who has found nothing else, so there is still something to play.
export const firstNonAiTrack = findFirstNonAiTrack();

export function trackById(id: string): MusicTrack | undefined {
	return catalogue.find((track) => track.id === id);
}

export function spotifyTrackUrl(spotifyId: string): string {
	return `https://open.spotify.com/track/${spotifyId}`;
}

export function isAvailable(track: MusicTrack, foundTrackIds: readonly string[]): boolean {
	return !track.locked || foundTrackIds.includes(track.id);
}

export function hiddenTracks(foundTrackIds: readonly string[]): MusicTrack[] {
	return catalogue.filter((track) => !isAvailable(track, foundTrackIds));
}

// Feck Off AI mode keeps AI-generated tracks from playing and from being found in the forest.
export function isAllowed(track: MusicTrack, feckOffAi: boolean): boolean {
	return !feckOffAi || !track.aiGenerated;
}

export function isPlayable(track: MusicTrack, foundTrackIds: readonly string[], feckOffAi: boolean): boolean {
	return isAvailable(track, foundTrackIds) && isAllowed(track, feckOffAi);
}

export function playableTracks(foundTrackIds: readonly string[], feckOffAi: boolean): MusicTrack[] {
	return catalogue.filter((track) => isPlayable(track, foundTrackIds, feckOffAi));
}

export function findableTracks(foundTrackIds: readonly string[], feckOffAi: boolean): MusicTrack[] {
	return hiddenTracks(foundTrackIds).filter((track) => isAllowed(track, feckOffAi));
}

// Spotify gives a listener it does not recognise 30-second previews, so once that is seen a track with a Bandcamp copy
// offers Bandcamp's player too, where it always plays in full. A Bandcamp player that is active stays on offer, so it
// goes on playing when another tab hears Spotify in full.
export function bandcampOffer(
	track: MusicTrack | undefined,
	spotifyPreview: boolean,
	bandcampActive: boolean,
): BandcampCopy | undefined {
	if ((spotifyPreview || bandcampActive) && track?.source === TrackSource.Spotify)
		return track.bandcamp;
	return undefined;
}

export function playbackSource(track: MusicTrack, bandcampActive: boolean): TrackSource {
	if (bandcampActive && track.source === TrackSource.Spotify && track.bandcamp)
		return TrackSource.Bandcamp;
	return track.source;
}

// The source that can play the whole track, which the track list shows.
export function fullTrackSource(track: MusicTrack, spotifyPreview: boolean): TrackSource {
	return bandcampOffer(track, spotifyPreview, false) ? TrackSource.Bandcamp : track.source;
}
