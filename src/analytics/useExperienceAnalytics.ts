import { useEffect } from "react";
import type { ConfigStore } from "@/experience/config/ConfigStore";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { RendererBackend } from "@/experience/types/RendererBackend";
import { AnalyticsEventName, LoadOutcome } from "@/types/Analytics";
import { analytics } from "./analytics";
import { analyticsLimits } from "./analyticsLimits";

// Falling back to the static scene also ends loading, but nothing of the forest was shown.
function loadOutcome(renderer: RendererBackend, timedOut: boolean): LoadOutcome {
	if (renderer === RendererBackend.Fallback)
		return LoadOutcome.Fallback;
	return timedOut ? LoadOutcome.TimedOut : LoadOutcome.Ready;
}

// Call before any effect that sets the renderer, so the subscription sees the experience start. The load time comes from
// the home page's stopwatch.
export function useExperienceAnalytics(config: ConfigStore, reducedMotion: boolean, loadElapsed: () => number): void {
	useEffect(() => {
		analytics.setContext({ reducedMotion });
	}, [reducedMotion]);

	useEffect(() => {
		analytics.setContext({ quality: config.qualityLevel });
		return config.api.subscribe((state, previous) => {
			const level = state.qualityLevel;
			const before = previous.qualityLevel;
			if (level === before)
				return;

			analytics.setContext({ quality: level });
			analytics.track({ name: AnalyticsEventName.QualityChanged, item: before });
		});
	}, [config]);

	useEffect(() => useExperienceUiStore.subscribe((state, previous) => {
		if (state.renderer !== previous.renderer)
			analytics.setContext({ renderer: state.renderer });
		if (previous.renderer === RendererBackend.Pending && state.renderer !== RendererBackend.Pending)
			analytics.track({ name: AnalyticsEventName.ExperienceStart });
		if (state.loaded && !previous.loaded) {
			const value = Math.min(analyticsLimits.maxLoadMs, Math.round(loadElapsed()));
			analytics.track({ name: AnalyticsEventName.Loaded, detail: loadOutcome(state.renderer, state.loadTimedOut), value });
		}
	}), [loadElapsed]);
}
