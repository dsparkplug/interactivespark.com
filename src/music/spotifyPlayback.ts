import type { SpotifyPlaybackUpdate } from "@/types/Spotify";
import { signal } from "./signal";

const finishedMargin = 250;
const jumpBackMargin = 3000;
const jumpBackWithinMs = 2000;
const previewLimit = 30_500;

// Spotify takes a while to load and start, so listening is timed from its first report of playing, not from the press.
const playing = signal();
export const onSpotifyPlaying = playing.listen;
export const reportSpotifyPlaying = playing.send;

// Tabbing into the Bandcamp player is not a press, but the visitor may then start it from the keyboard, unseen by the
// site. Once keyboard focus has stayed there for a moment, Spotify pauses so the two do not play over each other, and
// the music stays on.
const makeWay = signal();
export const onSpotifyMakeWay = makeWay.listen;
export const makeWayForBandcamp = makeWay.send;

// Spotify plays a listener it does not recognise a preview of at most 30 seconds, and reports the preview's length as
// the track's. Real tracks that short are rare enough to ignore.
export function isSpotifyPreview(update: SpotifyPlaybackUpdate["data"]): boolean {
	return update.duration > 0 && update.duration <= previewLimit;
}

export interface PlayingReport {
	position: number;
	at: number;
}

// Spotify sends no event when a track ends. A preview reports its position reaching its duration and stops there
// without pausing. A full track stops at or a little before the end, and may then report its position back at the
// start. A pause short of the last moment is not an end in itself, because the visitor may press pause in Spotify's own
// player just before the end. A jump back to the start counts only soon after playing near the end, so a visitor who
// pauses there and later seeks back to the start stays on the track.
export function spotifyTrackEnded(update: SpotifyPlaybackUpdate["data"], lastPlaying: PlayingReport | null, now: number): boolean {
	if (update.duration <= 0)
		return false;
	if (update.position >= update.duration - finishedMargin)
		return true;

	const playedIntoEnd = lastPlaying !== null && lastPlaying.position >= update.duration - jumpBackMargin;
	const jumpedBackFromEnd = update.position === 0 && playedIntoEnd && now - lastPlaying.at <= jumpBackWithinMs;
	return jumpedBackFromEnd;
}
