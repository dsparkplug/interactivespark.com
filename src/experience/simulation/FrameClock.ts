import { clamp } from "../shared/math";

export class FrameClock {
	private readonly _maxDelta: number;
	private _frameCount = 0;
	private _elapsed = 0;
	private _delta = 0;

	constructor(maxDelta: number) {
		this._maxDelta = maxDelta;
	}

	get frameCount(): number {
		return this._frameCount;
	}

	get elapsed(): number {
		return this._elapsed;
	}

	get delta(): number {
		return this._delta;
	}

	// The step a frame of this length advances time by, without advancing it.
	step(rawDelta: number): number {
		return Number.isFinite(rawDelta) ? clamp(rawDelta, 0, this._maxDelta) : 0;
	}

	tick(rawDelta: number): number {
		const delta = this.step(rawDelta);
		this._frameCount++;
		this._elapsed += delta;
		this._delta = delta;
		return delta;
	}
}
