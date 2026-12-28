import type { ExperienceConfig } from "../config/schema";
import { copyVec3, type Vec3, vec3 } from "../shared/vec3";

type PulseSettings = ExperienceConfig["pulse"];

// A ring of light expanding from the spark after a click or tap.
export class PulseState {
	readonly origin: Vec3 = vec3();
	private _age = 0;
	private _active = false;
	private _lastTrigger = Number.NEGATIVE_INFINITY;
	private _radius = 0;
	private _strength = 0;
	private _count = 0;

	get count(): number {
		return this._count;
	}

	get active(): boolean {
		return this._active;
	}

	get radius(): number {
		return this._radius;
	}

	// 1 at the moment of the click, fading to 0 as the ring reaches its maximum radius.
	get strength(): number {
		return this._strength;
	}

	trigger(origin: Vec3, time: number, settings: PulseSettings): boolean {
		if (time - this._lastTrigger < settings.cooldown)
			return false;

		copyVec3(this.origin, origin);
		this._lastTrigger = time;
		this._age = 0;
		this._radius = 0;
		this._strength = 1;
		this._active = true;
		this._count++;
		return true;
	}

	update(dt: number, settings: PulseSettings): void {
		if (!this._active)
			return;

		this._age += dt;
		this._radius = this._age * settings.speed;
		if (this._radius >= settings.maxRadius) {
			this._active = false;
			this._strength = 0;
			return;
		}

		const progress = this._radius / settings.maxRadius;
		this._strength = (1 - progress) * (1 - progress);
	}
}
