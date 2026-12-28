// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type AudioStubs, FakeAudioContext, stubAudio } from "../test/fakeAudio";
import { flushPromises } from "../test/flushPromises";
import { setVisibility } from "../test/visibility";
import { MusicEngine, type MusicEngineEvents } from "./MusicEngine";
import { inMilliseconds, musicSettings } from "./musicSettings";

function createEngine(events: Partial<MusicEngineEvents> = {}): { engine: MusicEngine; audio: HTMLAudioElement } {
	const engine = new MusicEngine(musicSettings, { refused: vi.fn(), resumed: vi.fn(), ended: vi.fn(), ...events });
	const audio = document.createElement("audio");
	engine.attach(audio);
	return { engine, audio };
}

interface RejectionEvents {
	on: (event: "unhandledRejection", listener: (reason: unknown) => void) => void;
	off: (event: "unhandledRejection", listener: (reason: unknown) => void) => void;
}

// Vitest does not report a rejection that nothing handles, so the tests listen for one themselves. The app's types
// leave out Node's process.
async function unhandledRejections(act: () => void): Promise<unknown[]> {
	const nodeProcess = (globalThis as unknown as { process: RejectionEvents }).process;
	const reasons: unknown[] = [];
	const record = (reason: unknown): void => void reasons.push(reason);
	nodeProcess.on("unhandledRejection", record);
	act();
	await flushPromises();
	nodeProcess.off("unhandledRejection", record);
	return reasons;
}

// A mock handles every promise it returns, so a closed context is a subclass instead.
class ClosedAudioContext extends FakeAudioContext {
	static suspends = 0;

	override resume(): Promise<void> {
		return Promise.reject(new DOMException("The context is closed.", "InvalidStateError"));
	}

	override suspend(): Promise<void> {
		ClosedAudioContext.suspends++;
		return Promise.reject(new DOMException("The context is closed.", "InvalidStateError"));
	}
}

// Like a browser, and unlike jsdom, the element sets paused at once and fires play and pause as queued tasks, and its
// play promise settles after the play event.
function browserLikeAudio(): HTMLAudioElement {
	const audio = document.createElement("audio");
	let paused = true;
	Object.defineProperty(audio, "paused", { get: () => paused });
	audio.play = () => {
		if (!paused)
			return Promise.resolve();

		paused = false;
		return new Promise((resolve) => {
			setTimeout(() => {
				audio.dispatchEvent(new Event("play"));
				resolve();
			}, 0);
		});
	};
	audio.pause = () => {
		if (paused)
			return;

		paused = true;
		setTimeout(() => audio.dispatchEvent(new Event("pause")), 0);
	};
	return audio;
}

function gainRamps(): number[] {
	return FakeAudioContext.instances[0]?.gainNode.gain.ramps ?? [];
}

describe("MusicEngine", () => {
	let stubs: AudioStubs;

	beforeEach(() => {
		stubs = stubAudio();
	});

	it("shows the music as off when something other than the player pauses the track", () => {
		const refused = vi.fn();
		const { engine, audio } = createEngine({ refused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		audio.dispatchEvent(new Event("pause"));

		expect(refused).toHaveBeenCalledOnce();
	});

	it("shows the music as on when something other than the player plays the track after pausing it", () => {
		const resumed = vi.fn();
		const { engine, audio } = createEngine({ resumed });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		audio.dispatchEvent(new Event("play"));
		audio.dispatchEvent(new Event("pause"));

		audio.dispatchEvent(new Event("play"));

		expect(resumed).toHaveBeenCalledOnce();
	});

	it("does not count its own start as a play from elsewhere", () => {
		const resumed = vi.fn();
		const { engine, audio } = createEngine({ resumed });
		engine.prepare();

		engine.play("/night.mp3", 0.5);
		audio.dispatchEvent(new Event("play"));

		expect(resumed).not.toHaveBeenCalled();
	});

	it("does not turn the music back on when its own play arrives after a refused context turned it off", async () => {
		vi.stubGlobal("AudioContext", ClosedAudioContext);
		const audio = browserLikeAudio();
		const events = { refused: vi.fn(), resumed: vi.fn(), ended: vi.fn() };
		const engine = new MusicEngine(musicSettings, events);
		events.refused.mockImplementation(() => engine.pause());
		engine.attach(audio);
		engine.prepare();

		engine.play("/night.mp3", 0.5);
		await vi.waitFor(() => expect(audio.paused).toBe(true));
		await new Promise((resolve) => setTimeout(resolve, 10));

		expect(events.refused).toHaveBeenCalledOnce();
		expect(events.resumed).not.toHaveBeenCalled();
	});

	it("still follows a play from elsewhere after its own play has arrived", async () => {
		const resumed = vi.fn();
		const audio = browserLikeAudio();
		const engine = new MusicEngine(musicSettings, { refused: vi.fn(), resumed, ended: vi.fn() });
		engine.attach(audio);
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		await new Promise((resolve) => setTimeout(resolve, 10));
		audio.pause();
		await new Promise((resolve) => setTimeout(resolve, 10));

		void audio.play();
		await new Promise((resolve) => setTimeout(resolve, 10));

		expect(resumed).toHaveBeenCalledOnce();
	});

	it("does not count a play that arrives during its own fade-out as a play from elsewhere", () => {
		vi.useFakeTimers();
		const resumed = vi.fn();
		const { engine, audio } = createEngine({ resumed });
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		engine.pause();
		audio.dispatchEvent(new Event("play"));

		expect(resumed).not.toHaveBeenCalled();
	});

	it("shows the music as off when the track fails to play", () => {
		const refused = vi.fn();
		const { engine, audio } = createEngine({ refused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		audio.dispatchEvent(new Event("error"));

		expect(refused).toHaveBeenCalledOnce();
	});

	it("loads a track again when it is played after failing to load", () => {
		const { engine, audio } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		Object.defineProperty(audio, "error", { value: { code: 4 }, configurable: true });
		audio.dispatchEvent(new Event("error"));
		const setSource = vi.spyOn(HTMLMediaElement.prototype, "src", "set");

		engine.play("/night.mp3", 0.5);

		expect(setSource).toHaveBeenCalledWith("/night.mp3");
	});

	it("does not count its own fade-out as a pause from elsewhere", () => {
		vi.useFakeTimers();
		const refused = vi.fn();
		const { engine, audio } = createEngine({ refused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		engine.pause();
		vi.runAllTimers();
		audio.dispatchEvent(new Event("pause"));

		expect(refused).not.toHaveBeenCalled();
	});

	it("moves on rather than stopping when a track pauses as it ends", () => {
		const refused = vi.fn();
		const ended = vi.fn();
		const { engine, audio } = createEngine({ refused, ended });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		Object.defineProperty(audio, "ended", { value: true });

		audio.dispatchEvent(new Event("pause"));
		audio.dispatchEvent(new Event("ended"));

		expect(refused).not.toHaveBeenCalled();
		expect(ended).toHaveBeenCalledOnce();
	});

	it("ignores a pause from before the track started again", () => {
		const refused = vi.fn();
		const { engine, audio } = createEngine({ refused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		Object.defineProperty(audio, "paused", { value: false });

		audio.dispatchEvent(new Event("pause"));

		expect(refused).not.toHaveBeenCalled();
	});

	it("creates one audio context however often it is prepared", () => {
		const { engine } = createEngine();

		engine.prepare();
		engine.prepare();

		expect(FakeAudioContext.instances).toHaveLength(1);
	});

	it("refuses to play before it is prepared, so the music does not show as playing", () => {
		const refused = vi.fn();
		const { engine } = createEngine({ refused });

		engine.play("/night.mp3", 0.5);

		expect(stubs.play).not.toHaveBeenCalled();
		expect(refused).toHaveBeenCalledOnce();
	});

	it("lets a press go on when the browser refuses an audio context, and refuses the mp3 it then plays", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.stubGlobal("AudioContext", class {
			constructor() {
				throw new DOMException("Too many audio contexts", "NotSupportedError");
			}
		});
		const refused = vi.fn();
		const { engine } = createEngine({ refused });

		engine.prepare();
		engine.play("/night.mp3", 0.5);

		expect(warn).toHaveBeenCalledOnce();
		expect(refused).toHaveBeenCalledOnce();
	});

	it("shows the music as off when the audio context cannot resume", async () => {
		vi.stubGlobal("AudioContext", ClosedAudioContext);
		const refused = vi.fn();
		const { engine } = createEngine({ refused });

		const unhandled = await unhandledRejections(() => {
			engine.prepare();
			engine.play("/night.mp3", 0.5);
		});

		expect(unhandled).toEqual([]);
		expect(refused).toHaveBeenCalledOnce();
	});

	it("keeps the music off without a refusal when the audio context cannot suspend", async () => {
		vi.stubGlobal("AudioContext", ClosedAudioContext);
		ClosedAudioContext.suspends = 0;
		const refused = vi.fn();
		const { engine } = createEngine({ refused });
		engine.prepare();

		const unhandled = await unhandledRejections(() => {
			engine.pause();
			engine.dispose();
		});

		expect(unhandled).toEqual([]);
		expect(ClosedAudioContext.suspends).toBe(2);
		expect(refused).not.toHaveBeenCalled();
	});

	it("fades the gain up to the volume when it plays", () => {
		const { engine, audio } = createEngine();
		engine.prepare();

		engine.play("/night.mp3", 0.5);

		expect(audio.src).toContain("/night.mp3");
		expect(gainRamps()).toEqual([0.5]);
	});

	it("takes the fade-in time in seconds, as the audio clock counts", () => {
		const { engine } = createEngine();
		engine.prepare();

		engine.play("/night.mp3", 0.5);

		expect(FakeAudioContext.instances[0]?.gainNode.gain.rampEnds).toEqual([musicSettings.fadeIn]);
	});

	it("fades a new track in from silence when the source changes while the music plays", () => {
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		const gain = FakeAudioContext.instances[0]?.gainNode.gain;
		if (gain)
			gain.value = 0.5;
		const fadeStart = gain && vi.spyOn(gain, "setValueAtTime");

		engine.play("/dawn.mp3", 0.5);

		expect(fadeStart).toHaveBeenLastCalledWith(0, expect.any(Number));
		expect(gainRamps().at(-1)).toBe(0.5);
	});

	it("fades in from silence when a track plays again from the start", () => {
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		const gain = FakeAudioContext.instances[0]?.gainNode.gain;
		if (gain)
			gain.value = 0.5;
		const fadeStart = gain && vi.spyOn(gain, "setValueAtTime");

		engine.replay();

		expect(fadeStart).toHaveBeenLastCalledWith(0, expect.any(Number));
	});

	it("fades in from the current gain when the same track is turned back on during its fade-out", () => {
		vi.useFakeTimers();
		const { engine, audio } = createEngine();
		// jsdom leaves out the media error, which a browser reports as null for a track that loaded.
		Object.defineProperty(audio, "error", { value: null, configurable: true });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		engine.pause();
		const gain = FakeAudioContext.instances[0]?.gainNode.gain;
		if (gain)
			gain.value = 0.3;
		const fadeStart = gain && vi.spyOn(gain, "setValueAtTime");

		engine.play("/night.mp3", 0.5);

		expect(fadeStart).toHaveBeenLastCalledWith(0.3, expect.any(Number));
	});

	it("only changes the volume when asked to play the same track again", () => {
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		engine.play("/night.mp3", 0.2);

		expect(stubs.play).toHaveBeenCalledTimes(1);
		expect(gainRamps()).toEqual([0.5, 0.2]);
	});

	it("fades the gain to zero and pauses once the fade has finished", () => {
		vi.useFakeTimers();
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		engine.pause();
		vi.advanceTimersByTime(inMilliseconds(musicSettings.fadeOut));

		expect(gainRamps().at(-1)).toBe(0);
		expect(stubs.pause).toHaveBeenCalled();
	});

	it("suspends the audio context once a fade-out has finished and resumes it to play again", () => {
		vi.useFakeTimers();
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		engine.pause();
		vi.advanceTimersByTime(inMilliseconds(musicSettings.fadeOut));
		const suspendedWhilePaused = FakeAudioContext.instances[0]?.suspended;

		engine.play("/night.mp3", 0.5);

		expect(suspendedWhilePaused).toBe(true);
		expect(FakeAudioContext.instances[0]?.suspended).toBe(false);
	});

	it("keeps playing when the page is hidden", () => {
		vi.useFakeTimers();
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		setVisibility("hidden");
		vi.advanceTimersByTime(inMilliseconds(musicSettings.fadeOut));

		expect(stubs.pause).not.toHaveBeenCalled();
		expect(gainRamps()).toEqual([0.5]);
	});

	it("reports a play that the browser refuses", async () => {
		stubAudio(() => Promise.reject(new Error("NotAllowedError")));
		const onRefused = vi.fn();
		const { engine } = createEngine({ refused: onRefused });
		engine.prepare();

		engine.play("/night.mp3", 0.5);

		await vi.waitFor(() => expect(onRefused).toHaveBeenCalled());
	});

	it("keeps the new track playing when switching tracks aborts the previous play", async () => {
		const aborts: (() => void)[] = [];
		stubAudio(() => new Promise((_resolve, reject) => aborts.push(() => reject(new DOMException("Interrupted", "AbortError")))));
		const onRefused = vi.fn();
		const { engine } = createEngine({ refused: onRefused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		engine.play("/dawn.mp3", 0.5);

		aborts[0]?.();
		await flushPromises();

		expect(onRefused).not.toHaveBeenCalled();
	});

	it("suspends the audio context again after a press that starts nothing", async () => {
		const { engine } = createEngine();

		engine.prepare();
		await flushPromises();

		expect(FakeAudioContext.instances[0]?.suspended).toBe(true);
	});

	it("keeps the audio context running after a press that starts a track", async () => {
		const { engine } = createEngine();

		engine.prepare();
		engine.play("/night.mp3", 0.5);
		await flushPromises();

		expect(FakeAudioContext.instances[0]?.suspended).toBe(false);
	});

	it("sets the track again on a new audio element after it was disposed", () => {
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		engine.dispose();
		const second = document.createElement("audio");
		// jsdom leaves out the element's error, which a browser holds as null until a load fails.
		Object.defineProperty(second, "error", { value: null });
		engine.attach(second);
		engine.prepare();

		engine.play("/night.mp3", 0.5);

		expect(second.getAttribute("src")).toBe("/night.mp3");
	});

	it("suspends the audio context when paused while no mp3 is playing", () => {
		const { engine } = createEngine();
		engine.prepare();

		engine.pause();

		expect(FakeAudioContext.instances[0]?.suspended).toBe(true);
	});

	it("pauses a track that something else started while it is not wanted", () => {
		const { engine, audio } = createEngine();
		engine.prepare();
		Object.defineProperty(audio, "paused", { value: false });

		engine.pause();

		expect(stubs.pause).toHaveBeenCalledOnce();
	});

	it("pauses a track that went on playing after the audio context refused to resume", async () => {
		vi.stubGlobal("AudioContext", ClosedAudioContext);
		const refused = vi.fn();
		const { engine, audio } = createEngine({ refused });
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		Object.defineProperty(audio, "paused", { value: false });
		await vi.waitFor(() => expect(refused).toHaveBeenCalled());

		engine.pause();

		expect(stubs.pause).toHaveBeenCalledOnce();
	});

	it("leaves the context running until a fade-out finishes when paused again during it", () => {
		vi.useFakeTimers();
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);
		engine.pause();

		engine.pause();
		const suspendedDuringFade = FakeAudioContext.instances[0]?.suspended;
		vi.advanceTimersByTime(inMilliseconds(musicSettings.fadeOut));

		expect(suspendedDuringFade).toBe(false);
		expect(FakeAudioContext.instances[0]?.suspended).toBe(true);
	});

	it("reports a track that plays to its end", () => {
		const ended = vi.fn();
		const { engine, audio } = createEngine({ ended });
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		audio.dispatchEvent(new Event("ended"));

		expect(ended).toHaveBeenCalledTimes(1);
	});

	it("plays the same track again when asked to replay it", () => {
		const { engine } = createEngine();
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		engine.replay();

		expect(stubs.play).toHaveBeenCalledTimes(2);
	});

	it("suspends the audio context when disposed", () => {
		const { engine } = createEngine();
		engine.prepare();

		engine.dispose();

		expect(FakeAudioContext.instances[0]?.suspended).toBe(true);
	});

	it("picks up the same audio graph when prepared again after being disposed", () => {
		const { engine, audio } = createEngine();
		engine.prepare();
		engine.dispose();

		engine.attach(audio);
		engine.prepare();
		engine.play("/night.mp3", 0.5);

		expect(FakeAudioContext.instances).toHaveLength(1);
		expect(stubs.play).toHaveBeenCalled();
	});
});
