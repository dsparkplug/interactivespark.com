import { inMilliseconds, type MusicSettings } from "./musicSettings";

interface AudioSessionNavigator {
	audioSession?: { type: string };
}

// Without a playback session iOS Safari mutes web audio when the ring switch is silent.
function requestPlaybackSession(): void {
	const session = (navigator as Navigator & AudioSessionNavigator).audioSession;
	if (session)
		session.type = "playback";
}

interface AudioGraph {
	context: AudioContext;
	gain: GainNode;
}

// An audio element can feed only one audio context for as long as it exists, so its graph is kept with it. A player
// that is disposed and prepared again, as React's development reloads do, picks the same graph back up.
const graphs = new WeakMap<HTMLMediaElement, AudioGraph>();

function graphFor(audio: HTMLMediaElement): AudioGraph {
	let graph = graphs.get(audio);
	if (!graph) {
		const context = new AudioContext();
		const gain = context.createGain();
		gain.gain.value = 0;
		context.createMediaElementSource(audio).connect(gain).connect(context.destination);
		graph = { context, gain };
		graphs.set(audio, graph);
	}
	return graph;
}

// A context that cannot suspend only goes on rendering silence.
function suspend(context: AudioContext): void {
	context.suspend().catch(() => undefined);
}

export interface MusicEngineEvents {
	refused: () => void;
	resumed: () => void;
	ended: () => void;
}

// Plays one track at a time through a Web Audio gain node, because iOS Safari ignores `audio.volume`.
export class MusicEngine {
	private _audio: HTMLAudioElement | null = null;
	private _context: AudioContext | null = null;
	private _gain: GainNode | null = null;
	private _pauseTimer: ReturnType<typeof setTimeout> | undefined;
	private _wantsPlaying = false;
	private _attempt = 0;
	// The attempt whose own play event is still to come. Only a paused element fires one.
	private _ownPlay: number | null = null;
	private _src = "";
	private _volume = 0;

	constructor(private readonly _settings: MusicSettings, private readonly _events: MusicEngineEvents) {}

	attach(audio: HTMLAudioElement | null): void {
		this._audio?.removeEventListener("ended", this.handleEnded);
		this._audio?.removeEventListener("pause", this.handlePause);
		this._audio?.removeEventListener("play", this.handlePlay);
		this._audio?.removeEventListener("error", this.refuse);
		this._audio = audio;
		audio?.addEventListener("ended", this.handleEnded);
		audio?.addEventListener("pause", this.handlePause);
		audio?.addEventListener("play", this.handlePlay);
		audio?.addEventListener("error", this.refuse);
	}

	// Every press resumes the context in case it starts a track. Some presses change nothing the engine follows, so once
	// the press's store changes have run, a context with nothing to play is suspended again.
	prepare(): void {
		if (!this._audio)
			return;

		if (!this._context) {
			// The browser can refuse a new audio context, and the press must still turn the music on, so a track that
			// needs this context is then refused when it plays.
			let graph: AudioGraph;
			try {
				graph = graphFor(this._audio);
			} catch (error) {
				console.warn("Web Audio could not start, so the mp3 tunes cannot play.", error);
				return;
			}
			this._context = graph.context;
			this._gain = graph.gain;
			requestPlaybackSession();
		}
		this._context.resume().catch(this.refuse);
		queueMicrotask(this.settle);
	}

	play(src: string, volume: number): void {
		if (this._wantsPlaying && src === this._src) {
			this.setVolume(volume);
			return;
		}

		this._wantsPlaying = true;
		this._volume = volume;
		// A track that failed to load keeps its error until its source is set again, and play() then fails at once.
		if (this._audio && (src !== this._src || this._audio.error !== null)) {
			this._audio.src = src;
			this._src = src;
			this.start(0);
		} else {
			this.start();
		}
	}

	// A press resumes the context even when the music plays through Spotify or Bandcamp, and the system controls or a
	// refused context can leave the track playing, so both are stopped again here unless a fade-out will stop them.
	pause(): void {
		if (this._wantsPlaying) {
			this._wantsPlaying = false;
			this.stop();
		} else if (this._pauseTimer === undefined) {
			if (this._audio?.paused === false)
				this._audio.pause();
			if (this._context)
				suspend(this._context);
		}
	}

	replay(): void {
		if (!this._wantsPlaying || !this._audio)
			return;

		this._audio.currentTime = 0;
		this.start(0);
	}

	setVolume(volume: number): void {
		this._volume = volume;
		if (this._wantsPlaying)
			this.ramp(volume, this._settings.volumeRamp);
	}

	dispose(): void {
		this.cancelPause();
		this._wantsPlaying = false;
		if (!this._context)
			return;

		this._audio?.pause();
		suspend(this._context);
		this._context = null;
		this._gain = null;
		// The next element attached starts with no source, so the same track must be set on it again.
		this._src = "";
	}

	// A new source fades in from silence. The same source fades from wherever the gain is, so turning the music back on
	// during a fade-out carries on smoothly.
	private start(from?: number): void {
		const audio = this._audio;
		const context = this._context;
		if (!audio || !context) {
			this.refuse();
			return;
		}

		this.cancelPause();
		context.resume().catch(this.refuse);
		// Changing the source rejects the previous play with an AbortError, which is not a refusal.
		const attempt = ++this._attempt;
		this._ownPlay = audio.paused ? attempt : null;
		audio.play().then(() => this.settleOwnPlay(attempt), (error: unknown) => {
			this.settleOwnPlay(attempt);
			if (attempt === this._attempt && !(error instanceof DOMException && error.name === "AbortError"))
				this.refuse();
		});
		this.ramp(this._volume, this._settings.fadeIn, from);
	}

	// Once faded out, the audio context is suspended too, so a paused player stops rendering silence.
	private stop(): void {
		const audio = this._audio;
		const context = this._context;
		if (!audio)
			return;

		this.ramp(0, this._settings.fadeOut);
		this.cancelPause();
		this._pauseTimer = setTimeout(() => {
			this._pauseTimer = undefined;
			audio.pause();
			if (context)
				suspend(context);
		}, inMilliseconds(this._settings.fadeOut));
	}

	private readonly settle = (): void => {
		if (this._context && !this._wantsPlaying && this._pauseTimer === undefined)
			suspend(this._context);
	};

	private settleOwnPlay(attempt: number): void {
		if (this._ownPlay === attempt)
			this._ownPlay = null;
	}

	private cancelPause(): void {
		clearTimeout(this._pauseTimer);
		this._pauseTimer = undefined;
	}

	private readonly refuse = (): void => {
		if (!this._wantsPlaying)
			return;

		this._wantsPlaying = false;
		this._events.refused();
	};

	// The gain's value lags behind a value set for the current moment, so a fade from silence passes its start in.
	private ramp(target: number, duration: number, from?: number): void {
		if (!this._context || !this._gain)
			return;

		const now = this._context.currentTime;
		const gain = this._gain.gain;
		gain.cancelScheduledValues(now);
		gain.setValueAtTime(from ?? gain.value, now);
		gain.linearRampToValueAtTime(target, now + duration);
	}

	private readonly handleEnded = (): void => {
		if (this._wantsPlaying)
			this._events.ended();
	};

	// Media keys, the lock screen or the system can pause the track, and the music must then show as off. A track
	// that ends pauses first, and one started again since the event was queued is no longer paused.
	private readonly handlePause = (): void => {
		const audio = this._audio;
		if (audio?.paused && !audio.ended)
			this.refuse();
	};

	// The same controls can play the track again, and the music must then show as on, or the track plays into a
	// suspended context and is not heard. A play the engine started itself does not count, even when a refused context
	// has turned the music off before its event arrives, and nor does one queued before its own fade-out.
	private readonly handlePlay = (): void => {
		if (this._ownPlay !== null) {
			this._ownPlay = null;
			return;
		}
		if (!this._wantsPlaying && this._pauseTimer === undefined)
			this._events.resumed();
	};
}
