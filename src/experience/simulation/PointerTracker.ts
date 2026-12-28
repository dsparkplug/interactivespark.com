import { clamp } from "../shared/math";
import { damp } from "../shared/Spring";

interface Brake {
	// The guide's height when braking began.
	originY: number;
	// How far down the visitor has dragged, where the input measures it itself.
	measuredDrag: number | null;
}

// Tracks the guide position in normalised device coordinates (-1 to 1, +Y up) and a smoothed speed. A held finger or
// movement key keeps the pointer engaged while still, a held mouse button or Space brakes, and a mouse leaving the
// window sets it away until it moves. The brake drag is how far down the visitor has dragged since braking began,
// measured from the guide's height then unless the input measures it itself.
export class PointerTracker {
	private _x: number;
	private _y: number;
	private _previousX: number;
	private _previousY: number;
	private _velocityX = 0;
	private _velocityY = 0;
	private _speed = 0;
	private _hasInput = false;
	private _held = false;
	private _away = false;
	private _brake: Brake | null = null;

	constructor(x = 0, y = 0) {
		this._x = clamp(x, -1, 1);
		this._y = clamp(y, -1, 1);
		this._previousX = this._x;
		this._previousY = this._y;
	}

	get x(): number {
		return this._x;
	}

	get y(): number {
		return this._y;
	}

	// Screen units per second, smoothed like the speed.
	get velocityX(): number {
		return this._velocityX;
	}

	get velocityY(): number {
		return this._velocityY;
	}

	get speed(): number {
		return this._speed;
	}

	get hasInput(): boolean {
		return this._hasInput;
	}

	get held(): boolean {
		return this._held;
	}

	get away(): boolean {
		return this._away;
	}

	get braking(): boolean {
		return this._brake !== null;
	}

	get brakeDrag(): number | null {
		if (!this._brake)
			return null;
		return this._brake.measuredDrag ?? this._brake.originY - this._y;
	}

	setPosition(x: number, y: number): void {
		this._x = clamp(x, -1, 1);
		this._y = clamp(y, -1, 1);
		this._hasInput = true;
		this._away = false;
	}

	setHeld(held: boolean): void {
		this._held = held;
		if (held)
			this._away = false;
	}

	setBraking(braking: boolean, measuredDrag: number | null = null): void {
		if (!braking) {
			this._brake = null;
			return;
		}

		this._brake ??= { originY: this._y, measuredDrag: null };
		this._brake.measuredDrag = measuredDrag;
	}

	leave(): void {
		this._away = true;
		this._held = false;
		this._brake = null;
	}

	moveBy(dx: number, dy: number): void {
		this.setPosition(this._x + dx, this._y + dy);
	}

	tick(dt: number, smoothingTime: number): void {
		if (dt <= 0)
			return;

		const rawX = (this._x - this._previousX) / dt;
		const rawY = (this._y - this._previousY) / dt;
		const rate = 1 / Math.max(smoothingTime, 1e-4);
		this._velocityX = damp(this._velocityX, rawX, rate, dt);
		this._velocityY = damp(this._velocityY, rawY, rate, dt);
		this._speed = Math.hypot(this._velocityX, this._velocityY);
		this._previousX = this._x;
		this._previousY = this._y;
	}
}
