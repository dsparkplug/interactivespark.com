import type { ExperienceConfig } from "../config/schema";
import { tanHalfFov } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { damp } from "../shared/Spring";
import type { Viewport } from "../types/Viewport";

type TravelSettings = ExperienceConfig["travel"];

// A screen narrower than the reference aspect shows less of the forest to either side, so holding the pointer
// towards a side edge turns the view by up to the missing angle. A wide screen never turns.
export class LookAround {
	private _yaw = 0;

	// Radians the view turns to the right; negative turns it to the left.
	get yaw(): number {
		return this._yaw;
	}

	update(pointerX: number, viewport: Readonly<Viewport>, dt: number, settings: TravelSettings): void {
		const tanHalfHeight = tanHalfFov(viewport);
		const missing = Math.atan(tanHalfHeight * settings.lookAroundAspect) - Math.atan(tanHalfHeight * viewport.aspect);
		const reach = smoothstep(settings.lookAroundStart, 1, Math.abs(pointerX));
		const target = Math.sign(pointerX) * reach * Math.max(0, missing) * settings.lookAround;
		this._yaw = damp(this._yaw, target, settings.lookAroundRate, dt);
	}
}
