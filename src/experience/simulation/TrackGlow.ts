import type { ExperienceConfig } from "../config/schema";
import { smoothstep } from "../shared/smoothstep";
import { damp } from "../shared/Spring";
import type { TrackGuide } from "./TrackGuide";

type SparkSettings = ExperienceConfig["spark"];

// How close the pointer is to the centre of the trail, shown on the spark so the visitor can find where it travels
// best. Leaving the pointer at rest fades it, as the traveller stops. The glint flashes each time the pointer reaches
// the centre, and rearms once it has strayed to where the glow begins. A pointer that has rested or left the window
// does not glint, although the trail can still sweep under it as the camera turns.
export class TrackGlow {
	private _amount = 0;
	private _glint = 0;
	private _armed = true;

	get amount(): number {
		return this._amount;
	}

	get glint(): number {
		return this._glint;
	}

	update(track: Readonly<Pick<TrackGuide, "distance" | "awake">>, dt: number, settings: SparkSettings): void {
		const distance = track.distance;
		const centred = 1 - smoothstep(settings.trackGlowInner, settings.trackGlowOuter, distance);
		this._amount = damp(this._amount, centred * track.awake, settings.trackGlowRate, dt);
		this._glint = damp(this._glint, 0, settings.trackGlintRate, dt);
		if (distance <= settings.trackGlowInner && this._armed && track.awake >= 1) {
			this._glint = 1;
			this._armed = false;
		} else if (distance >= settings.trackGlowOuter) {
			this._armed = true;
		}
	}
}
