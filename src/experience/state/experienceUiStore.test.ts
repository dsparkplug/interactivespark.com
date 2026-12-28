import { beforeEach, describe, expect, it } from "vitest";
import { DiscoveryType } from "../types/Discovery";
import { RendererBackend } from "../types/RendererBackend";
import { useExperienceUiStore } from "./experienceUiStore";

describe("useExperienceUiStore", () => {
	beforeEach(() => {
		useExperienceUiStore.getState().reset();
	});

	it("finishes loading when the renderer falls back", () => {
		useExperienceUiStore.getState().setRenderer(RendererBackend.Fallback);

		expect(useExperienceUiStore.getState()).toMatchObject({
			renderer: RendererBackend.Fallback,
			loaded: true,
			loadTimedOut: false,
			loadProgress: 1,
		});
	});

	it("keeps loading when a real renderer is chosen", () => {
		useExperienceUiStore.getState().setRenderer(RendererBackend.WebGl);

		expect(useExperienceUiStore.getState()).toMatchObject({ renderer: RendererBackend.WebGl, loaded: false });
	});

	it("keeps a timed-out load marked as timed out when the renderer falls back afterwards", () => {
		useExperienceUiStore.getState().finishLoading(true);

		useExperienceUiStore.getState().setRenderer(RendererBackend.Fallback);

		expect(useExperienceUiStore.getState()).toMatchObject({ renderer: RendererBackend.Fallback, loaded: true, loadTimedOut: true });
	});

	it("gives a replacement discovery card a new serial, so it animates afresh", () => {
		useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, "First.", 3);
		const first = useExperienceUiStore.getState().discoveryCard;

		useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, "Second.", 3);

		expect(useExperienceUiStore.getState().discoveryCard).toMatchObject({ note: "Second.", serial: (first?.serial ?? 0) + 1 });
	});
});
