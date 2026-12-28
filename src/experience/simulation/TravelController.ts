import type { ExperienceConfig } from "../config/schema";
import { clamp } from "../shared/math";
import { damp, Spring } from "../shared/Spring";

type TravelSettings = ExperienceConfig["travel"];

// What drives travel each frame. The guide is the share of full speed asked for by the track, the ride or a drag
// forward under the brake, whichever is driving. Airborne says the traveller is in the air over a jump, and the
// backstop is the touchdown of the last jump behind, which reversing never crosses.
export interface TravelInput {
	guide: number;
	approachFactor: number;
	arrival: number;
	reverseFactor: number;
	pointerX: number;
	isMoving: boolean;
	braking: boolean;
	airborne: boolean;
	backstop: number;
}

function rateTowards(target: number, speed: number, braking: boolean, settings: TravelSettings): number {
	if (speed < 0 || (speed === 0 && target < 0))
		return target < speed ? settings.acceleration : settings.brakeDeceleration;
	if (braking)
		return settings.brakeDeceleration;
	return target > speed ? settings.acceleration : settings.deceleration;
}

// The limit follows a steady deceleration to the stopping point. Above it, the traveller must slow harder to stop in
// the distance left, which is the limit squared over twice that deceleration.
function arrivalDeceleration(speed: number, limit: number, settings: TravelSettings): number {
	if (limit <= 0)
		return Number.POSITIVE_INFINITY;
	return settings.approachDeceleration * Math.max(1, (speed / limit) ** 2);
}

// The guide drives travel; pausing coasts to a stop, and braking stops faster. The approach factor keeps a glide going
// towards a discovery after a pause begins, and the arrival limit stops it short. Under the brake the reverse factor
// backs up, at most the reverse limit behind the furthest point, passing through rest. Over a jump the traveller
// carries at least the air carry speed and ignores the brake, so it always lands.
export class TravelController {
	private readonly _speed = new Spring(0);
	private _distance = 0;
	private _furthest = 0;
	private _lateral = 0;
	private _backstop = Number.NEGATIVE_INFINITY;
	private _backingUp = false;

	get distance(): number {
		return this._distance;
	}

	get furthest(): number {
		return this._furthest;
	}

	get speed(): number {
		return this._speed.value;
	}

	get lateral(): number {
		return this._lateral;
	}

	// Whether the brake is driving the traveller backwards. Once it stops, the speed eases towards 0 from below without
	// reaching it, so a negative speed alone does not mean the traveller is still backing up.
	get backingUp(): boolean {
		return this._backingUp;
	}

	update(input: Readonly<TravelInput>, dt: number, settings: TravelSettings): void {
		if (dt <= 0)
			return;

		const previous = this._speed.value;
		const carry = input.airborne && previous >= 0 ? settings.airCarry * settings.maxSpeed : 0;
		const brake = input.braking && carry === 0;
		const limit = Math.max(carry, input.arrival * settings.maxSpeed);
		const guided = input.isMoving ? input.guide : 0;
		const forward = Math.max(carry, Math.min(limit, clamp(Math.max(guided, input.approachFactor), 0, 1) * settings.maxSpeed));
		this._backstop = input.backstop;
		const target = brake ? -this.reverseSpeed(input.reverseFactor, settings) : forward;
		this._backingUp = target < 0;
		this._speed.step(target, rateTowards(target, previous, brake, settings), dt);
		if (this._speed.value > limit)
			this._speed.reset(Math.min(this._speed.value, Math.max(limit, previous - arrivalDeceleration(previous, limit, settings) * dt)));
		if ((previous > 0 && this._speed.value < 0) || (previous < 0 && this._speed.value > 0))
			this._speed.reset(0);

		this._distance += this._speed.value * dt;
		const limitPoint = this.limitPoint(settings);
		if (this._distance < limitPoint) {
			this._distance = limitPoint;
			this._speed.reset(0);
		}
		this._furthest = Math.max(this._furthest, this._distance);
		this._lateral = damp(this._lateral, input.pointerX * settings.steerStrength, settings.steerRate, dt);
	}

	// How far the traveller would still coast if it stopped being guided now: the area left under the speed spring as it
	// settles to 0 from its current speed and rate of change.
	coastDistance(settings: TravelSettings): number {
		const speed = this._speed.value;
		if (speed <= 0)
			return 0;

		const omega = settings.deceleration;
		return Math.max(0, (2 * omega * speed + this._speed.velocity) / (omega * omega));
	}

	private limitPoint(settings: TravelSettings): number {
		return Math.max(0, this._furthest - settings.reverseLimit, this._backstop);
	}

	private reverseSpeed(reverseFactor: number, settings: TravelSettings): number {
		const room = this._distance - this.limitPoint(settings);
		const ramp = clamp(room / settings.reverseSlowDistance, 0, 1);
		return clamp(reverseFactor, 0, 1) * ramp * settings.reverseSpeed * settings.maxSpeed;
	}
}
