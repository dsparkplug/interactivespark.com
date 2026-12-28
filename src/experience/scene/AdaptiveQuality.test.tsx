import type { RenderCallback } from "@react-three/fiber";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigStore } from "../config/ConfigStore";
import defaults from "../config/experience.json";
import { QualityGovernor } from "../config/QualityGovernor";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { QualityLevel } from "../types/QualityLevel";
import { AdaptiveQuality } from "./AdaptiveQuality";

const harness = vi.hoisted(() => ({
	frame: undefined as RenderCallback | undefined,
	config: undefined as ConfigStore | undefined,
	governor: undefined as QualityGovernor | undefined,
}));

vi.mock("./useSafeFrame", () => ({
	useSafeFrame: (callback: RenderCallback) => {
		harness.frame = callback;
	},
}));

vi.mock("./ExperienceContext", () => ({
	useExperience: () => ({ config: harness.config, qualityGovernor: harness.governor }),
}));

function mount(enabled = true): ConfigStore {
	const config = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false });
	harness.config = config;
	harness.governor = new QualityGovernor();
	render(<AdaptiveQuality enabled={enabled} />);
	return config;
}

function playFrames(fps: number, seconds: number): void {
	act(() => {
		for (let frame = 0; frame < fps * seconds; frame++)
			harness.frame?.({} as Parameters<RenderCallback>[0], 1 / fps);
	});
}

describe("AdaptiveQuality", () => {
	afterEach(() => {
		harness.frame = undefined;
		useExperienceUiStore.getState().reset();
	});

	it("does not measure frames behind the loading screen", () => {
		mount();

		expect(harness.frame).toBeUndefined();
	});

	it("does not measure frames when adaptive quality is off", () => {
		useExperienceUiStore.getState().finishLoading();

		mount(false);

		expect(harness.frame).toBeUndefined();
	});

	it("applies the governor's step to the configuration once loading has finished", () => {
		useExperienceUiStore.getState().finishLoading();
		const config = mount();

		playFrames(40, defaults.quality.startSeconds + 1.1);

		expect(config.qualityLevel).toBe(QualityLevel.Medium);
	});
});
