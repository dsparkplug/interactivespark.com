import type { ExperienceConfig } from "../experience/config/schema";
import type { HeightField } from "../experience/procedural/HeightField";
import type { TrailCurve } from "../experience/procedural/TrailCurve";
import type { CameraRig } from "../experience/simulation/CameraRig";
import type { Simulation } from "../experience/simulation/Simulation";
import type { ScreenPoint } from "../experience/types/ScreenPoint";
import type { Viewport } from "../experience/types/Viewport";
import { defaultConfig } from "./configs";

type TravelSettings = ExperienceConfig["travel"];

// What a track guide measures: the stretch of trail ahead of a distance, seen from its reference view.
export interface TrackView {
	view: CameraRig;
	trail: TrailCurve;
	ground: HeightField;
	distance: number;
	viewport: Readonly<Viewport>;
	settings: TravelSettings;
}

const sample = { x: 0, z: 0, heading: 0 };

// The trail a simulation's track guide measures, with the default trail settings unless the test changed them.
export function simulationTrack(simulation: Simulation, settings: TravelSettings = defaultConfig.travel): TrackView {
	return {
		view: simulation.track.view,
		trail: simulation.trailCurve,
		ground: simulation.ground.ride,
		distance: simulation.travel.distance,
		viewport: simulation.viewport,
		settings,
	};
}

// A point on the trail on screen, from 0 at the near end of the measured stretch to 1 at its far end. Returns false
// when the point is behind the view.
export function pointAlongTrack(track: Readonly<TrackView>, fraction: number, out: ScreenPoint): boolean {
	const { settings } = track;
	track.trail.sample(track.distance + settings.trackNear + (settings.trackFar - settings.trackNear) * fraction, sample);
	return track.view.project(sample.x, track.ground.heightAt(sample.x, sample.z), sample.z, track.viewport, out);
}
