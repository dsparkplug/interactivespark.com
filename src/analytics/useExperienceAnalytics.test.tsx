import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { ConfigStore } from "@/experience/config/ConfigStore";
import defaults from "@/experience/config/experience.json";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { QualityLevel } from "@/experience/types/QualityLevel";
import { RendererBackend } from "@/experience/types/RendererBackend";
import { AnalyticsEventName, LoadOutcome } from "@/types/Analytics";
import { analytics } from "./analytics";
import { type AnalyticsEventInput } from "./eventSchema";
import { useExperienceAnalytics } from "./useExperienceAnalytics";

function loadedEvents(track: MockInstance<typeof analytics.track>): AnalyticsEventInput[] {
	return track.mock.calls
		.map(([event]) => event)
		.filter((event) => event.name === AnalyticsEventName.Loaded);
}

function loadedOutcomes(track: MockInstance<typeof analytics.track>): unknown[] {
	return loadedEvents(track).map((event) => ("detail" in event ? event.detail : null));
}

function newConfig(): ConfigStore {
	return new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false });
}

describe("useExperienceAnalytics", () => {
	beforeEach(() => {
		useExperienceUiStore.getState().reset();
	});

	it("records a load that falls back to the static scene as a fallback, not as ready", () => {
		const track = vi.spyOn(analytics, "track");
		renderHook(() => useExperienceAnalytics(newConfig(), false, () => 0));

		useExperienceUiStore.getState().setRenderer(RendererBackend.Fallback);

		expect(loadedOutcomes(track)).toEqual([LoadOutcome.Fallback]);
	});

	it("records a forest that finishes loading as ready", () => {
		const track = vi.spyOn(analytics, "track");
		renderHook(() => useExperienceAnalytics(newConfig(), false, () => 0));

		useExperienceUiStore.getState().setRenderer(RendererBackend.WebGl);
		useExperienceUiStore.getState().finishLoading();

		expect(loadedOutcomes(track)).toEqual([LoadOutcome.Ready]);
	});

	it("records the load time from the home page's stopwatch", () => {
		const track = vi.spyOn(analytics, "track");
		renderHook(() => useExperienceAnalytics(newConfig(), false, () => 3000.4));

		useExperienceUiStore.getState().setRenderer(RendererBackend.WebGl);
		useExperienceUiStore.getState().finishLoading();

		expect(loadedEvents(track)).toEqual([expect.objectContaining({ value: 3000 })]);
	});
});
