import type { VisualFrame } from "../experience/discoveries/models/DiscoveryVisual";
import { vec3 } from "../experience/shared/vec3";
import { defaultConfig } from "./configs";

// A discovery model's frame at the start, animated, without eyeshine or rousing, with the given fields changed.
export function visualFrame(overrides: Partial<VisualFrame> = {}): VisualFrame {
	return {
		time: 0,
		motionTime: 0,
		eyeshine: 0,
		animate: true,
		motion: 1,
		camera: vec3(),
		spark: vec3(),
		roused: 0,
		scene: null,
		settings: defaultConfig.discoveries,
		...overrides,
	};
}
