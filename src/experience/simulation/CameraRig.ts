import type { ExperienceConfig } from "../config/schema";
import type { HeightField } from "../procedural/HeightField";
import type { TrailCurve, TrailSample } from "../procedural/TrailCurve";
import { tanHalfFov } from "../shared/math";
import { Spring } from "../shared/Spring";
import { addScaledVec3, crossVec3, normaliseVec3, setVec3, subtractVec3, type Vec3, vec3 } from "../shared/vec3";
import type { ScreenPoint } from "../types/ScreenPoint";
import type { Viewport } from "../types/Viewport";

type TravelSettings = ExperienceConfig["travel"];

export interface RigInput {
	distance: number;
	lateral: number;
	pointerX: number;
	pointerY: number;
	motionScale: number;
	roll: number;
	// Radians the view turns to the right about the camera, beyond the yaw that follows the pointer.
	look: number;
	// Radians the view tilts up from looking along the trail.
	pitch: number;
}

const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
// The pointer moves the camera half as far up and down as it does sideways.
const verticalParallaxShare = 0.5;
// The aim moves sideways by half the look-ahead when the pointer is at a side edge and yawFollow is 1.
const yawShiftShare = 0.5;

// Radians the view turns to the right to follow the pointer, as seen from the camera on a straight trail.
export function pointerYaw(pointerX: number, settings: TravelSettings): number {
	return Math.atan(pointerX * settings.yawFollow * yawShiftShare);
}
// The aim moves half as far sideways as the camera, so a camera off the centreline looks back in towards it.
const aimLateralShare = 0.5;

// Places the camera low on the trail looking ahead along it, with a little sideways steer, sway and parallax. It rides
// like a full-suspension bike: the camera and the point it looks at each follow the ground through a critically damped
// spring, so a sudden step, such as the edge of a boardwalk, is absorbed rather than jolting the view.
export class CameraRig {
	readonly position: Vec3 = vec3();
	readonly target: Vec3 = vec3();
	readonly forward: Vec3 = vec3(0, 0, -1);
	readonly right: Vec3 = vec3(1, 0, 0);
	readonly up: Vec3 = vec3(0, 1, 0);
	private readonly _trail: TrailCurve;
	private readonly _ground: HeightField;
	private readonly _here: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _ahead: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _seat = new Spring();
	private readonly _aim = new Spring();
	private _settled = false;

	constructor(trail: TrailCurve, ground: HeightField) {
		this._trail = trail;
		this._ground = ground;
	}

	update(input: Readonly<RigInput>, dt: number, settings: TravelSettings): void {
		const trail = this._trail;
		const ground = this._ground;
		trail.sample(input.distance, this._here);
		trail.sample(input.distance + settings.lookAhead, this._ahead);

		const rightX = Math.cos(this._here.heading);
		const rightZ = Math.sin(this._here.heading);
		const parallaxX = input.pointerX * settings.parallax * input.motionScale;
		const parallaxY = input.pointerY * settings.parallax * verticalParallaxShare * input.motionScale;
		const sway = Math.sin(input.distance * settings.swayFrequency * Math.PI * 2) * settings.swayAmplitude * input.motionScale;
		const offset = input.lateral + parallaxX;

		const x = this._here.x + rightX * offset;
		const z = this._here.z + rightZ * offset;
		const seat = this.suspend(this._seat, ground.heightAt(x, z), settings, dt);
		setVec3(this.position, x, seat + settings.cameraHeight + sway + parallaxY, z);

		const aheadRightX = Math.cos(this._ahead.heading);
		const aheadRightZ = Math.sin(this._ahead.heading);
		const yawShift = Math.tan(pointerYaw(input.pointerX, settings)) * settings.lookAhead;
		const targetOffset = input.lateral * aimLateralShare + yawShift;
		const aheadX = this._ahead.x + aheadRightX * targetOffset - x;
		const aheadZ = this._ahead.z + aheadRightZ * targetOffset - z;
		const cos = Math.cos(input.look);
		const sin = Math.sin(input.look);
		const tx = x + aheadX * cos - aheadZ * sin;
		const tz = z + aheadZ * cos + aheadX * sin;
		const aim = this.suspend(this._aim, ground.heightAt(tx, tz), settings, dt);
		const tilt = Math.tan(input.pitch) * Math.hypot(tx - x, tz - z);
		setVec3(this.target, tx, aim + settings.cameraHeight - settings.lookDown + tilt, tz);
		this._settled = true;

		normaliseVec3(subtractVec3(this.forward, this.target, this.position));
		normaliseVec3(crossVec3(this.right, this.forward, worldUp));
		crossVec3(this.up, this.right, this.forward);
		this.applyRoll(input.roll);
	}

	private suspend(spring: Spring, ground: number, settings: TravelSettings, dt: number): number {
		if (!this._settled)
			spring.reset(ground);
		return spring.step(ground, settings.suspensionRate, dt);
	}

	// Leans the view about the forward axis; a positive roll leans to the right.
	private applyRoll(roll: number): void {
		if (roll === 0)
			return;

		const cos = Math.cos(roll);
		const sin = Math.sin(roll);
		const right = this.right;
		const up = this.up;
		const rightX = right.x * cos - up.x * sin;
		const rightY = right.y * cos - up.y * sin;
		const rightZ = right.z * cos - up.z * sin;
		setVec3(up, up.x * cos + right.x * sin, up.y * cos + right.y * sin, up.z * cos + right.z * sin);
		setVec3(right, rightX, rightY, rightZ);
	}

	// Distance of a world point in front of the camera, along its view direction.
	depthOf(x: number, y: number, z: number): number {
		return (x - this.position.x) * this.forward.x + (y - this.position.y) * this.forward.y + (z - this.position.z) * this.forward.z;
	}

	// Projects a world point to normalised device coordinates (-1..1, +Y up). Returns false if it is behind the camera.
	project(x: number, y: number, z: number, viewport: Readonly<Viewport>, out: ScreenPoint): boolean {
		const depth = this.depthOf(x, y, z);
		if (depth <= 0)
			return false;

		const dx = x - this.position.x;
		const dy = y - this.position.y;
		const dz = z - this.position.z;
		const halfHeight = tanHalfFov(viewport) * depth;
		out.x = (dx * this.right.x + dy * this.right.y + dz * this.right.z) / (halfHeight * viewport.aspect);
		out.y = (dx * this.up.x + dy * this.up.y + dz * this.up.z) / halfHeight;
		return true;
	}

	// Converts a point on the view plane at the given depth into world space.
	viewPoint(out: Vec3, depth: number, across: number, upwards: number): Vec3 {
		setVec3(out, this.position.x, this.position.y, this.position.z);
		addScaledVec3(out, this.forward, depth);
		addScaledVec3(out, this.right, across);
		return addScaledVec3(out, this.up, upwards);
	}
}
