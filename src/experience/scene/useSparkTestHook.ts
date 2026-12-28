import { useEffect } from "react";
import { useExperienceUiStore } from "../state/experienceUiStore";
import type { ExperienceRuntime } from "./ExperienceContext";

// In test mode, exposes the forest's state to the end-to-end tests on window.__sparkTest.
export function useSparkTestHook(runtime: ExperienceRuntime, enabled: boolean): void {
	useEffect(() => {
		if (!enabled)
			return;

		const { simulation } = runtime;
		window.__sparkTest = {
			get renderer() {
				return useExperienceUiStore.getState().renderer;
			},
			get reducedMotion() {
				return runtime.config.reducedMotion;
			},
			get frameCount() {
				return simulation.clock.frameCount;
			},
			get simulation() {
				return simulation.snapshot();
			},
			// isLoaded is true for a type never marked as loading. The preload effect marks every type in the same commit as
			// this one, so no test can call this before it has.
			discoveryLoaded(type) {
				return simulation.discoveries.isLoaded(type);
			},
			failNextFrame() {
				const tick = simulation.tick.bind(simulation);
				simulation.tick = () => {
					simulation.tick = tick;
					throw new Error("A frame-loop failure forced by a test.");
				};
			},
		};
		return () => {
			delete window.__sparkTest;
		};
	}, [enabled, runtime]);
}
