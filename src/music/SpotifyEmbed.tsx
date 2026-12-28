import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { type SpotifyController, SpotifyEvent } from "@/types/Spotify";
import { spotifyTrackUrl } from "./catalogue";
import { musicEngine } from "./musicPlayer";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import { loadSpotifyApi } from "./spotifyApi";
import { isSpotifyPreview, onSpotifyMakeWay, type PlayingReport, reportSpotifyPlaying, spotifyTrackEnded } from "./spotifyPlayback";
import styles from "./MusicControl.module.css";

interface SpotifyEmbedProps {
	spotifyId: string;
	visible: boolean;
	// A Bandcamp player beside this one offers the track.
	hasFallback: boolean;
	previewNoteCollapsed?: boolean;
}

interface StartWatch {
	started: () => void;
	stop: () => void;
}

// Spotify may never start, for example when the browser refuses a start without a press, or the track is not available
// in the listener's region. The music is then shown as off, unless a Bandcamp player beside it can still play the track.
function watchStart(hasFallback: () => boolean): StartWatch {
	let timer = 0;
	const expire = (): void => {
		if (!useMusicStore.getState().bandcampActive && !hasFallback())
			useMusicStore.getState().setPlaying(false);
	};
	const arm = (playing: boolean): void => {
		window.clearTimeout(timer);
		if (playing)
			timer = window.setTimeout(expire, inMilliseconds(musicSettings.spotifyStartTimeout));
	};

	arm(useMusicStore.getState().playing);
	const unsubscribe = useMusicStore.subscribe((state, previous) => {
		if (state.playing !== previous.playing)
			arm(state.playing && !state.bandcampActive);
	});
	return {
		started: () => window.clearTimeout(timer),
		stop: () => {
			window.clearTimeout(timer);
			unsubscribe();
		},
	};
}

enum FollowState {
	Unplayed = "unplayed",
	Following = "following",
	AwaitingPlay = "awaiting-play",
	AwaitingPause = "awaiting-pause",
	Ended = "ended",
	MakingWay = "making-way",
	MadeWay = "made-way",
}

function answers(state: FollowState, playing: boolean): boolean {
	if (state === FollowState.Following)
		return true;
	return state === FollowState.AwaitingPause ? !playing : playing;
}

// Spotify reports its state several times a second, so a report sent before it acted on the last request would undo
// that request. Reports are ignored until one answers what was asked for. Spotify sends no report until it first plays,
// so until then a request has no answer to wait for, and only a report of playing is followed. When a track ends while
// it is meant to be playing, another found tune follows, or this one starts again. Spotify repeats its last report, so
// an end is acted on once. A report copied into the store is not sent back to Spotify as a request. A pause made to
// leave the Bandcamp player quiet is not copied either, because the visitor may be playing the track there.
function follow(controller: SpotifyController, started: () => void): () => void {
	let state = FollowState.Unplayed;
	let playRequested = false;
	let lastPlaying: PlayingReport | null = null;
	let reporting = false;

	const copyToStore = (playing: boolean): void => {
		reporting = true;
		try {
			useMusicStore.getState().setPlaying(playing);
		} finally {
			reporting = false;
		}
	};

	const playOn = (): void => {
		state = FollowState.Ended;
		lastPlaying = null;
		// Music started from Spotify's own play button never prepared the audio for an mp3 that may follow.
		musicEngine.prepare();
		if (!useMusicStore.getState().playing)
			copyToStore(true);
		if (!useMusicStore.getState().moveToAnotherFound()) {
			controller.seek(0);
			controller.resume();
		}
	};

	controller.addListener(SpotifyEvent.PlaybackUpdate, ({ data }) => {
		const preview = isSpotifyPreview(data);
		if (data.duration > 0 && preview !== useMusicStore.getState().spotifyPreview)
			useMusicStore.getState().setSpotifyPreview(preview);

		const playing = !data.isPaused;
		if (state === FollowState.MakingWay) {
			if (!playing)
				state = FollowState.MadeWay;
			return;
		}
		if (state === FollowState.MadeWay && !playing)
			return;

		// A full track that stops a little short of its end reports a pause, which turns the music off, before it reports
		// the jump back to the start.
		const now = performance.now();
		const playingOn = useMusicStore.getState().playing || data.position === 0;
		const ended = state !== FollowState.AwaitingPause && playingOn && spotifyTrackEnded(data, lastPlaying, now);
		if (playing)
			lastPlaying = { position: data.position, at: now };
		if (ended) {
			if (state !== FollowState.Ended)
				playOn();
			return;
		}

		if (state === FollowState.Ended)
			state = FollowState.AwaitingPlay;
		if (!answers(state, playing))
			return;

		state = FollowState.Following;
		if (useMusicStore.getState().playing !== playing)
			copyToStore(playing);
		if (playing)
			started();
		if (playing && !data.isBuffering)
			reportSpotifyPlaying();
	});

	const sync = (playing: boolean): void => {
		if (state !== FollowState.Unplayed)
			state = playing ? FollowState.AwaitingPlay : FollowState.AwaitingPause;
		if (!playing)
			controller.pause();
		else if (playRequested)
			controller.resume();
		else
			controller.play();
		playRequested ||= playing;
	};

	controller.addListener(SpotifyEvent.Ready, () => {
		if (useMusicStore.getState().playing)
			sync(true);
	});

	// A signal sent before Spotify's controller exists is lost, and Spotify starts as usual.
	const stopMakingWay = onSpotifyMakeWay(() => {
		if (!useMusicStore.getState().playing)
			return;

		state = FollowState.MakingWay;
		controller.pause();
	});

	// A press on the Bandcamp player turns the music on as this player is removed, so it must not start here.
	const unsubscribe = useMusicStore.subscribe(({ playing, bandcampActive }, previous) => {
		if (playing !== previous.playing && !bandcampActive && !reporting)
			sync(playing);
	});
	return () => {
		stopMakingWay();
		unsubscribe();
	};
}

export function SpotifyEmbed({ spotifyId, visible, hasFallback, previewNoteCollapsed = false }: SpotifyEmbedProps): ReactNode {
	const hostRef = useRef<HTMLDivElement>(null);
	const fallbackAvailable = useEffectEvent(() => hasFallback);
	const preview = useMusicStore((state) => state.spotifyPreview);
	const [generation, setGeneration] = useState(0);
	const [awaitingLogin, setAwaitingLogin] = useState(false);

	// The player only notices a login made in another tab when it loads again, so it reloads on the visitor's return.
	useEffect(() => {
		if (!awaitingLogin)
			return;

		const reload = (): void => {
			setAwaitingLogin(false);
			setGeneration((value) => value + 1);
		};
		window.addEventListener("focus", reload);
		return () => window.removeEventListener("focus", reload);
	}, [awaitingLogin]);

	useEffect(() => {
		const host = hostRef.current;
		if (!host)
			return;

		let cancelled = false;
		let controller: SpotifyController | null = null;
		let unsubscribe = (): void => undefined;
		let start: StartWatch | null = null;
		const placeholder = document.createElement("div");
		host.append(placeholder);

		void loadSpotifyApi().then((api) => {
			if (cancelled)
				return;

			start = watchStart(fallbackAvailable);
			const { started } = start;
			const options = { uri: `spotify:track:${spotifyId}`, width: "100%", height: musicSettings.spotifyEmbedHeight };
			api.createController(placeholder, options, (created) => {
				if (cancelled) {
					created.destroy();
					return;
				}

				controller = created;
				unsubscribe = follow(created, started);
			});
		}, () => {
			if (cancelled)
				return;

			// Spotify is unreachable, perhaps blocked, so the music must not show as playing, unless a Bandcamp player
			// beside it can still play the track. The next press loads it again, in case it was only briefly out of reach.
			if (!fallbackAvailable())
				useMusicStore.getState().setPlaying(false);
			unsubscribe = useMusicStore.subscribe((state, previous) => {
				if (state.playing && !previous.playing)
					setGeneration((value) => value + 1);
			});
		});

		return () => {
			cancelled = true;
			start?.stop();
			unsubscribe();
			controller?.destroy();
			host.replaceChildren();
		};
	}, [spotifyId, generation]);

	return (
		<div className={styles.embed} hidden={!visible} role="group" aria-label="Spotify player">
			<div ref={hostRef} />
			{preview && (
				<p className={styles.preview} hidden={previewNoteCollapsed} data-player-option>
					Spotify is playing a preview.{" "}
					<a href="https://accounts.spotify.com/login" target="_blank" rel="noreferrer" onClick={() => setAwaitingLogin(true)}>Log in to Spotify</a>
					{" "}for full tracks, or{" "}
					<a href={spotifyTrackUrl(spotifyId)} target="_blank" rel="noreferrer">open it in Spotify</a>.
				</p>
			)}
		</div>
	);
}
