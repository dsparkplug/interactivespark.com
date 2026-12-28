// Easy movement's ride, started and stopped with single presses rather than held. While it is on, the traveller keeps
// to the trail by itself. It can stop by itself near a travel cue, which it reports once so it can be announced. Each press
// that asks for a ride is reported once too, as one also carries the ride on past a discovery that has halted it.
export class Ride {
	private _active = false;
	private _used = false;
	private _pressed = false;
	private _stoppedNearEyes = false;

	get active(): boolean {
		return this._active;
	}

	// Whether the visitor has ever ridden, which counts as guiding the spark as moving the pointer does.
	get used(): boolean {
		return this._used;
	}

	start(): void {
		this._active = true;
		this._used = true;
		this._pressed = true;
	}

	stop(): void {
		this._active = false;
	}

	stopNearEyes(): void {
		if (!this._active)
			return;

		this._active = false;
		this._stoppedNearEyes = true;
	}

	consumePress(): boolean {
		const pressed = this._pressed;
		this._pressed = false;
		return pressed;
	}

	consumeStoppedNearEyes(): boolean {
		const stopped = this._stoppedNearEyes;
		this._stoppedNearEyes = false;
		return stopped;
	}
}
