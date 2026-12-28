import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setVisibility } from "../../test/visibility";
import { ConfigStore } from "../config/ConfigStore";
import defaults from "../config/experience.json";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { QualityLevel } from "../types/QualityLevel";
import { useLoadingTimeout } from "./useLoadingTimeout";

const waitSeconds = 10;

function mount(): void {
	const config = new ConfigStore({
		defaults,
		quality: QualityLevel.High,
		reducedMotion: false,
		developer: { ui: { loadingMaxWait: waitSeconds } },
	});
	renderHook(() => useLoadingTimeout(config));
}

describe("useLoadingTimeout", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
		useExperienceUiStore.getState().reset();
	});

	it("lifts the loading screen once the wait has passed, marking it timed out", () => {
		mount();

		vi.advanceTimersByTime(waitSeconds * 1000);

		expect(useExperienceUiStore.getState().loaded).toBe(true);
		expect(useExperienceUiStore.getState().loadTimedOut).toBe(true);
	});

	it("does not count the time the page was hidden", () => {
		mount();
		vi.advanceTimersByTime(4000);
		setVisibility("hidden");
		vi.advanceTimersByTime(60_000);
		setVisibility("visible");

		vi.advanceTimersByTime(5000);
		const beforeTheWait = useExperienceUiStore.getState().loaded;
		vi.advanceTimersByTime(1000);

		expect(beforeTheWait).toBe(false);
		expect(useExperienceUiStore.getState().loaded).toBe(true);
	});
});
