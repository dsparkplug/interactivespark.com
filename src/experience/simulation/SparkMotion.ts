import type { ExperienceConfig } from "../config/schema";
import type { HeightField } from "../procedural/HeightField";
import { createNoise1D, type Noise1D } from "../procedural/noise";
import { tanHalfFov } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { Spring } from "../shared/Spring";
import { copyVec3, type Vec3, vec3 } from "../shared/vec3";
import type { ScreenPoint } from "../types/ScreenPoint";
import type { Viewport } from "../types/Viewport";
import type { CameraRig } from "./CameraRig";

type SparkSettings = ExperienceConfig["spark"];

export interface SparkInput {
	rig: CameraRig;
	ground: HeightField;
	// The point on the screen the visitor guides the spark towards.
	guide: Readonly<ScreenPoint>;
	viewport: Readonly<Viewport>;
	time: number;
	// Travel speed in metres per second, negative while backing up.
	speed: number;
	// Metres the traveller would still coast if it stopped being guided now.
	coast: number;
}

const wanderPhase = 31.7;

// The spark follows the guide point with a spring in view space, so it trails the pointer sideways without
// falling behind the camera as it travels forward. It flies further ahead the faster the visitor travels, lighting the
// trail ahead, and comes back nearer when they stop, along the line through the guide point so it keeps its place on
// screen.
export class SparkMotion {
	readonly position: Vec3 = vec3();
	readonly velocity: Vec3 = vec3();
	// Where the spark will settle if the visitor stops now: the same point on screen at the still distance, in front of
	// where the camera will have coasted to.
	readonly resting: Vec3 = vec3();
	// Where the camera will have coasted to by then.
	readonly restingView: Vec3 = vec3();
	private readonly _previous: Vec3 = vec3();
	private readonly _across = new Spring(0);
	private readonly _upwards = new Spring(0);
	private readonly _distance = new Spring(0);
	private readonly _wanderX: Noise1D;
	private readonly _wanderY: Noise1D;
	private _restingHeading = 0;
	private _initialised = false;

	constructor(seed: number) {
		this._wanderX = createNoise1D(seed);
		this._wanderY = createNoise1D(seed + 1);
	}

	// Metres in front of the camera, between the still and moving distances.
	get distance(): number {
		return this._distance.value;
	}

	// The torch's heading once the visitor has stopped: from where the camera will have coasted to towards the resting
	// spark, as an angle from +z towards +x.
	get restingHeading(): number {
		return this._restingHeading;
	}

	update(input: Readonly<SparkInput>, dt: number, settings: SparkSettings): void {
		const { rig, ground, guide, viewport, time, speed, coast } = input;
		const targetDistance = settings.stillDistance
			+ (settings.distance - settings.stillDistance) * smoothstep(0, settings.distanceSpeed, Math.abs(speed));
		const distance = this._initialised ? this._distance.step(targetDistance, settings.distanceRate, dt) : targetDistance;
		if (!this._initialised)
			this._distance.reset(targetDistance);
		const halfHeight = tanHalfFov(viewport) * distance;
		const halfWidth = halfHeight * viewport.aspect;
		const across = guide.x * halfWidth + this._wanderX(time * settings.wanderFrequency) * settings.wanderAmplitude;
		const upwards = guide.y * halfHeight + this._wanderY(time * settings.wanderFrequency + wanderPhase) * settings.wanderAmplitude;

		if (this._initialised) {
			this._across.step(across, settings.followRate, dt);
			this._upwards.step(upwards, settings.followRate, dt);
		} else {
			this._across.reset(across);
			this._upwards.reset(upwards);
		}

		copyVec3(this._previous, this.position);
		rig.viewPoint(this.position, distance, this._across.value, this._upwards.value);
		const toRest = settings.stillDistance / distance;
		rig.viewPoint(this.resting, settings.stillDistance, this._across.value * toRest, this._upwards.value * toRest);
		this._restingHeading = Math.atan2(this.resting.x - rig.position.x, this.resting.z - rig.position.z);
		const level = Math.hypot(rig.forward.x, rig.forward.z) || 1;
		this.resting.x += (rig.forward.x / level) * coast;
		this.resting.z += (rig.forward.z / level) * coast;
		copyVec3(this.restingView, rig.position);
		this.restingView.x += (rig.forward.x / level) * coast;
		this.restingView.z += (rig.forward.z / level) * coast;
		this.resting.y = Math.max(this.resting.y, ground.heightAt(this.resting.x, this.resting.z) + settings.minHeight);
		const floor = ground.heightAt(this.position.x, this.position.z) + settings.minHeight;
		if (this.position.y < floor)
			this.position.y = floor;

		if (this._initialised && dt > 0) {
			this.velocity.x = (this.position.x - this._previous.x) / dt;
			this.velocity.y = (this.position.y - this._previous.y) / dt;
			this.velocity.z = (this.position.z - this._previous.z) / dt;
		}
		this._initialised = true;
	}
}
