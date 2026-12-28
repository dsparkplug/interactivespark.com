import type { DiscoveryType } from "./Discovery";
import type { RendererBackend } from "./RendererBackend";
import type { SimulationSnapshot } from "./SimulationSnapshot";

// What the page exposes on window.__sparkTest in test mode: live readings of the forest and a few controls.
export interface SparkTestHook {
	readonly renderer: RendererBackend;
	readonly reducedMotion: boolean;
	readonly frameCount: number;
	readonly simulation: SimulationSnapshot;
	// Whether every asset the discovery type needs has arrived, so it can be placed.
	discoveryLoaded(type: DiscoveryType): boolean;
	// Makes the next simulation step throw, to check that a frame-loop error shows the error page.
	failNextFrame(): void;
}

declare global {
	interface Window {
		__sparkTest?: SparkTestHook;
	}
}
