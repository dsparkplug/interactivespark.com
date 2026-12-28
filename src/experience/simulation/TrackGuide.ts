import type { ExperienceConfig } from "../config/schema";
import type { HeightField } from "../procedural/HeightField";
import type { TrailCurve, TrailSample } from "../procedural/TrailCurve";
import { clamp } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import type { ScreenPoint } from "../types/ScreenPoint";
import type { Viewport } from "../types/Viewport";
import { CameraRig, type RigInput } from "./CameraRig";
import type { PointerTracker } from "./PointerTracker";

type TravelSettings = ExperienceConfig["travel"];

export interface TrackInput {
	// The camera's place on the trail. The reference view leaves out its pointer, look and pitch.
	rig: Readonly<RigInput>;
	pointer: PointerTracker;
	viewport: Readonly<Viewport>;
}

// Where the pointer lies on the screen path from the nearest point of the trail to a target: its progress from 0 at
// the trail to 1 at the target, and its distance to either side of that path.
export interface ApproachMeasure {
	progress: number;
	sideways: number;
}

const trackSamples = 6;

// How strongly the pointer guides the traveller along the trail: 1 over the trail ahead, falling to 0 away from it.
// The trail is measured in a reference view without the pointer's yaw and parallax, so the camera turning towards
// the pointer cannot feed back into the measurement. It rides the same suspension as the camera, so the trail it
// measures is the trail the visitor sees. A pointer left at rest lets the traveller come to a stop.
export class TrackGuide {
	readonly view: CameraRig;
	private readonly _trail: TrailCurve;
	private readonly _ground: HeightField;
	private readonly _clearScreen: ScreenPoint = { x: 0, y: 0 };
	private readonly _reference: RigInput = {
		distance: 0,
		lateral: 0,
		pointerX: 0,
		pointerY: 0,
		motionScale: 1,
		roll: 0,
		look: 0,
		pitch: 0,
	};
	private readonly _sample: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _screen: ScreenPoint = { x: 0, y: 0 };
	private readonly _nearest: ScreenPoint = { x: 0, y: 0 };
	private readonly _xs = new Float64Array(trackSamples);
	private readonly _ys = new Float64Array(trackSamples);
	private _count = 0;
	private _restTime = Number.POSITIVE_INFINITY;
	private _distance = Number.POSITIVE_INFINITY;
	private _onTrack = 0;
	private _awake = 0;
	private _factor = 0;

	constructor(trail: TrailCurve, ground: HeightField) {
		this._trail = trail;
		this._ground = ground;
		this.view = new CameraRig(trail, ground);
	}

	// The pointer's weighted screen distance from the trail, or infinity when none of it is in front.
	get distance(): number {
		return this._distance;
	}

	// The factor from the pointer's position alone, before the rest rule and leaving the window apply.
	get onTrack(): number {
		return this._onTrack;
	}

	// 1 while the pointer is in the window and has not been left at rest, falling to 0 as the rest rule takes hold.
	get awake(): number {
		return this._awake;
	}

	get factor(): number {
		return this._factor;
	}

	update(input: Readonly<TrackInput>, dt: number, settings: TravelSettings): void {
		const pointer = input.pointer;
		this.project(input, dt, settings);
		this._distance = this.distanceTo(pointer.x, pointer.y, settings);
		this._onTrack = 1 - smoothstep(settings.trackInner, settings.trackOuter, this._distance);

		if (pointer.held || pointer.speed >= settings.restSpeed)
			this._restTime = 0;
		else
			this._restTime += dt;

		this._awake = pointer.away ? 0 : 1 - smoothstep(settings.restDelay, settings.restDelay + settings.restEase, this._restTime);
		this._factor = this._onTrack * this._awake;
	}

	// Whether a point in the world appears on screen well away from the trail, beyond where the track factor reaches 0,
	// measured in the track's reference view like the track factor itself. A point that cannot be seen is not clear.
	clearOfTrack(x: number, y: number, z: number, viewport: Readonly<Viewport>, settings: TravelSettings): boolean {
		const screen = this._clearScreen;
		return this.view.project(x, y, z, viewport, screen) && this.distanceTo(screen.x, screen.y, settings) > settings.trackOuter;
	}

	// Weighted screen distance from a point to the projected trail, or infinity when none of it is in front.
	private distanceTo(x: number, y: number, settings: TravelSettings): number {
		return this._count === 0 ? Number.POSITIVE_INFINITY : this.nearest(x, y, settings.trackVerticalWeight, this._nearest);
	}

	// Measures the pointer against the path from the trail to a target on screen. Returns false when the target sits
	// on the trail or none of the trail is in front.
	measureApproach(
		targetX: number,
		targetY: number,
		pointerX: number,
		pointerY: number,
		settings: TravelSettings,
		out: ApproachMeasure,
	): boolean {
		if (!this.nearestPoint(targetX, targetY, settings, this._screen))
			return false;

		const pathX = targetX - this._screen.x;
		const pathY = targetY - this._screen.y;
		const length = Math.hypot(pathX, pathY);
		if (length <= 0)
			return false;

		const offsetX = pointerX - this._screen.x;
		const offsetY = pointerY - this._screen.y;
		out.progress = (offsetX * pathX + offsetY * pathY) / (length * length);
		out.sideways = Math.abs(offsetX * pathY - offsetY * pathX) / length;
		return true;
	}

	// The point on the projected trail nearest a screen point, using the same weighting as distanceTo. Public so tests
	// can find where an approach starts.
	nearestPoint(x: number, y: number, settings: TravelSettings, out: ScreenPoint): boolean {
		if (this._count === 0)
			return false;

		this.nearest(x, y, settings.trackVerticalWeight, out);
		return true;
	}

	// Vertical distances count `weight` times as much as horizontal ones. Returns the weighted distance to the nearest
	// point, which it writes to `out`.
	private nearest(x: number, y: number, weight: number, out: ScreenPoint): number {
		let nearest = Number.POSITIVE_INFINITY;
		for (let i = 0; i < Math.max(1, this._count - 1); i++) {
			const startX = this._xs[i] ?? 0;
			const startY = this._ys[i] ?? 0;
			const next = Math.min(this._count - 1, i + 1);
			const t = segmentFraction(x, y * weight, startX, startY * weight, this._xs[next] ?? 0, (this._ys[next] ?? 0) * weight);
			const pointX = startX + ((this._xs[next] ?? 0) - startX) * t;
			const pointY = startY + ((this._ys[next] ?? 0) - startY) * t;
			const distance = Math.hypot(pointX - x, (pointY - y) * weight);
			if (distance < nearest) {
				nearest = distance;
				out.x = pointX;
				out.y = pointY;
			}
		}
		return nearest;
	}

	private project(input: Readonly<TrackInput>, dt: number, settings: TravelSettings): void {
		const { rig, viewport } = input;
		const trail = this._trail;
		const ground = this._ground;
		const reference = this._reference;
		reference.distance = rig.distance;
		reference.lateral = rig.lateral;
		reference.motionScale = rig.motionScale;
		reference.roll = rig.roll;
		this.view.update(reference, dt, settings);

		const spacing = (settings.trackFar - settings.trackNear) / (trackSamples - 1);
		this._count = 0;
		for (let i = 0; i < trackSamples; i++) {
			trail.sample(rig.distance + settings.trackNear + spacing * i, this._sample);
			const { x, z } = this._sample;
			if (!this.view.project(x, ground.heightAt(x, z), z, viewport, this._screen))
				continue;

			this._xs[this._count] = this._screen.x;
			this._ys[this._count] = this._screen.y;
			this._count++;
		}
	}
}

function segmentFraction(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
	const abx = bx - ax;
	const aby = by - ay;
	const lengthSquared = abx * abx + aby * aby;
	return lengthSquared > 0 ? clamp(((px - ax) * abx + (py - ay) * aby) / lengthSquared, 0, 1) : 0;
}
