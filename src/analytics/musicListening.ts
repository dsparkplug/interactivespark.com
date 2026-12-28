import { playbackSource, trackById } from "@/music/catalogue";
import { type MusicState, onTrackFound, useMusicStore } from "@/music/musicStore";
import { onSpotifyMakeWay, onSpotifyPlaying } from "@/music/spotifyPlayback";
import { AnalyticsEventName } from "@/types/Analytics";
import { type MusicTrack, TrackSource } from "@/types/Music";
import { analyticsLimits, millisecondsPerSecond } from "./analyticsLimits";
import type { AnalyticsTracker } from "./AnalyticsTracker";

interface Stretch {
	track: MusicTrack;
	source: TrackSource;
	// Null until Spotify first reports playing.
	startedAt: number | null;
}

const minimumSeconds = 3;
// Nothing says when Bandcamp's track ends, so one press counts for at most this long, which few tracks exceed.
const longestBandcampSeconds = 15 * 60;

function tuneDetails(track: MusicTrack, source: TrackSource): { item: string; detail: TrackSource } {
	return { item: track.id, detail: source };
}

// The music store follows real playback for the mp3s and the Spotify embed, so timing it covers both. A Spotify stretch
// starts at Spotify's first report of playing, so loading time and a failed load count for nothing. Bandcamp's player
// reports nothing, so a Bandcamp stretch runs from the visitor pressing it until the music stops or changes, up to a limit. A stretch
// is reported when the music stops or changes, and also when the page is hidden, in case the tab is then closed. The
// music plays on while the page is hidden, so a new stretch starts straight after that report.
export function startMusicListening(tracker: AnalyticsTracker, now: () => number = () => performance.now()): () => void {
	let stretch: Stretch | null = null;
	// The Spotify track that has reported playing since the music last stopped or changed.
	let heard: MusicTrack | null = null;
	// The latest that the track pressed in Bandcamp's player can still be playing, or Infinity for any other source.
	let bandcampEndsAt = Infinity;

	const close = (): void => {
		const startedAt = stretch?.startedAt ?? null;
		if (!stretch || startedAt === null) {
			stretch = null;
			return;
		}

		const seconds = Math.min(analyticsLimits.maxSeconds, (Math.min(now(), bandcampEndsAt) - startedAt) / millisecondsPerSecond);
		if (seconds >= minimumSeconds) {
			tracker.track({
				name: AnalyticsEventName.TuneListened,
				...tuneDetails(stretch.track, stretch.source),
				value: Math.round(seconds),
			});
		}
		stretch = null;
	};

	const follow = (state: MusicState): void => {
		const track = state.playing ? trackById(state.selectedTrackId) : undefined;
		const source = track && playbackSource(track, state.bandcampActive);
		if (stretch?.track === track && stretch?.source === source)
			return;

		close();
		if (heard !== track || source !== TrackSource.Spotify)
			heard = null;
		if (source !== TrackSource.Bandcamp)
			bandcampEndsAt = Infinity;
		else if (bandcampEndsAt === Infinity)
			bandcampEndsAt = now() + longestBandcampSeconds * millisecondsPerSecond;
		if (track && source)
			stretch = { track, source, startedAt: source === TrackSource.Spotify && heard !== track ? null : now() };
	};

	const removeSpotify = onSpotifyPlaying(() => {
		if (stretch?.source !== TrackSource.Spotify)
			return;

		heard = stretch.track;
		stretch.startedAt ??= now();
	});

	// Spotify pauses for the Bandcamp player without turning the music off, so its stretch ends here, and a new one waits
	// for Spotify to report playing again.
	const removeMakeWay = onSpotifyMakeWay(() => {
		if (stretch?.source !== TrackSource.Spotify)
			return;

		const { track, source } = stretch;
		close();
		heard = null;
		stretch = { track, source, startedAt: null };
	});

	const removeFound = onTrackFound((track) => tracker.track({ name: AnalyticsEventName.TuneFound, ...tuneDetails(track, track.source) }));
	const unsubscribe = useMusicStore.subscribe(follow);
	const removeHook = tracker.onHide(() => {
		close();
		follow(useMusicStore.getState());
	});
	follow(useMusicStore.getState());

	return () => {
		close();
		unsubscribe();
		removeFound();
		removeHook();
		removeSpotify();
		removeMakeWay();
	};
}
