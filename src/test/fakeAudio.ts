import { type MockInstance, vi } from "vitest";

export class FakeAudioParam {
	value = 0;
	readonly ramps: number[] = [];
	readonly rampEnds: number[] = [];

	cancelScheduledValues(): void {}

	setValueAtTime(value: number): void {
		this.value = value;
	}

	linearRampToValueAtTime(value: number, endTime: number): void {
		this.ramps.push(value);
		this.rampEnds.push(endTime);
	}
}

export interface AudioStubs {
	play: MockInstance<() => Promise<void>>;
	pause: MockInstance<() => void>;
}

interface FakeNode {
	connect: <T>(node: T) => T;
}

export class FakeAudioContext {
	static readonly instances: FakeAudioContext[] = [];
	readonly currentTime = 0;
	readonly destination = {};
	readonly gainNode = { gain: new FakeAudioParam(), connect: <T>(node: T): T => node };
	suspended = false;

	constructor() {
		FakeAudioContext.instances.push(this);
	}

	createGain(): FakeNode & { gain: FakeAudioParam } {
		return this.gainNode;
	}

	createMediaElementSource(): FakeNode {
		return { connect: (node) => node };
	}

	resume(): Promise<void> {
		this.suspended = false;
		return Promise.resolve();
	}

	suspend(): Promise<void> {
		this.suspended = true;
		return Promise.resolve();
	}
}

// jsdom implements neither media playback nor Web Audio.
export function stubAudio(playResult: () => Promise<void> = () => Promise.resolve()): AudioStubs {
	FakeAudioContext.instances.length = 0;
	vi.stubGlobal("AudioContext", FakeAudioContext);
	return {
		play: vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(playResult),
		pause: vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined),
	};
}
