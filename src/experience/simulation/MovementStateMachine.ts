import type { ExperienceConfig } from "../config/schema";
import { MovementState } from "../types/MovementState";

type MovementSettings = ExperienceConfig["movement"];

// The state a guide is in after being still for the given time.
export function movementStateFor(stillTime: number, settings: MovementSettings): MovementState {
	if (stillTime >= settings.longPause)
		return MovementState.LongPause;
	if (stillTime >= settings.mediumPause)
		return MovementState.MediumPause;
	if (stillTime >= settings.shortPause)
		return MovementState.ShortPause;
	return MovementState.Moving;
}

// Classifies the guide as moving or paused for increasing lengths of time from how strongly travel is guided. Values between
// stillFactor and moveFactor hold the current still time, which gives hysteresis so jitter near a threshold cannot
// flicker states.
export class MovementStateMachine {
	private _state = MovementState.Moving;
	private _previousState = MovementState.Moving;
	private _stillTime = 0;

	get state(): MovementState {
		return this._state;
	}

	get previousState(): MovementState {
		return this._previousState;
	}

	get stillTime(): number {
		return this._stillTime;
	}

	get isMoving(): boolean {
		return this._state === MovementState.Moving;
	}

	// Returns true when the state changed on this update.
	update(guide: number, dt: number, settings: MovementSettings): boolean {
		if (guide >= settings.moveFactor)
			this._stillTime = 0;
		else if (guide <= settings.stillFactor)
			this._stillTime += dt;

		const next = movementStateFor(this._stillTime, settings);
		if (next === this._state)
			return false;

		this._previousState = this._state;
		this._state = next;
		return true;
	}
}
