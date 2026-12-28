import { render, screen } from "@testing-library/react";
import { act, type ReactNode, useEffect } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { analytics } from "@/analytics/analytics";
import { RouteErrorPage } from "@/pages/RouteErrorPage";
import { AnalyticsEventName } from "@/types/Analytics";
import { bareForestParams } from "../test/bareForestParams";
import { noPlants } from "../test/configs";
import { AssetLibrary } from "./assets/AssetLibrary";
import { useAssetPreload } from "./assets/useAssetPreload";
import { ConfigLayerId } from "./config/resolveConfig";
import InteractiveForest from "./InteractiveForest";
import { createRenderer } from "./scene/createRenderer";
import type { ExperienceRuntime } from "./scene/ExperienceContext";
import { RendererLostError } from "./scene/RendererLostError";
import { RendererStartError } from "./scene/RendererStartError";
import { useExperienceUiStore } from "./state/experienceUiStore";
import { QualityLevel } from "./types/QualityLevel";
import { RendererBackend } from "./types/RendererBackend";

const harness = vi.hoisted(() => ({
	canvasError: undefined as Error | undefined,
	runtimeError: undefined as Error | undefined,
	fallbackMounts: 0,
	runtimes: [] as unknown[],
}));

// The canvas stands in for React Three Fiber's, which throws outwards whatever fails inside it, including a renderer
// that fails to start, and asks for its renderer once mounted.
vi.mock("@react-three/fiber", () => ({
	extend: () => undefined,
	Canvas: ({ gl }: { gl: (props: { canvas: unknown }) => Promise<unknown> }): ReactNode => {
		if (harness.canvasError)
			throw harness.canvasError;
		useEffect(() => {
			void gl({ canvas: document.createElement("canvas") });
		}, [gl]);
		return <canvas />;
	},
}));

vi.mock("@/components/ui/FallbackScene", () => ({
	FallbackScene: (): ReactNode => {
		useEffect(() => {
			harness.fallbackMounts += 1;
		}, []);
		return <p>Fallback scene</p>;
	},
}));

vi.mock("./scene/createRenderer", () => ({
	canRender: () => true,
	createRenderer: vi.fn(() => Promise.resolve({ renderer: {}, backend: RendererBackend.WebGl })),
}));

vi.mock(import("./scene/createRuntime"), async (importOriginal) => {
	const original = await importOriginal();
	return {
		...original,
		createRuntime: (...args: Parameters<typeof original.createRuntime>) => {
			if (harness.runtimeError)
				throw harness.runtimeError;
			const runtime = original.createRuntime(...args);
			harness.runtimes.push(runtime);
			return runtime;
		},
	};
});

vi.mock("./assets/useAssetPreload", () => ({ useAssetPreload: vi.fn() }));

const fallbackMessage = "Fallback scene";

function trackedErrors(track: MockInstance<typeof analytics.track>): unknown[] {
	return track.mock.calls.map(([event]) => event).filter((event) => event.name === AnalyticsEventName.Error);
}

function runtimes(): ExperienceRuntime[] {
	return harness.runtimes as ExperienceRuntime[];
}

function renderForest(): void {
	const params = bareForestParams("?seed=1&test");
	const router = createMemoryRouter([{
		path: "/",
		element: <InteractiveForest params={params} reducedMotion={false} loadElapsed={() => 0} />,
		errorElement: <RouteErrorPage />,
	}]);
	render(<RouterProvider router={router} />);
}

describe("InteractiveForest", () => {
	beforeEach(() => {
		harness.canvasError = undefined;
		harness.runtimeError = undefined;
		harness.fallbackMounts = 0;
		harness.runtimes = [];
		useExperienceUiStore.getState().reset();
		vi.spyOn(console, "error").mockImplementation(() => undefined);
	});

	it("shows the fallback scene, once, when the renderer fails to start", async () => {
		harness.canvasError = new RendererStartError(new Error("no context"));

		renderForest();

		expect(await screen.findByText(fallbackMessage)).toBeInTheDocument();
		expect(harness.fallbackMounts).toBe(1);
		expect(useExperienceUiStore.getState().renderer).toBe(RendererBackend.Fallback);
		expect(screen.queryByRole("heading", { name: "Lost in the Dark" })).not.toBeInTheDocument();
	});

	it("shows the error page when something inside the canvas fails", async () => {
		harness.canvasError = new Error("A frame failed.");

		renderForest();

		expect(await screen.findByRole("heading", { name: "Lost in the Dark" })).toBeInTheDocument();
		expect(screen.queryByText(fallbackMessage)).not.toBeInTheDocument();
	});

	it("records a renderer that fails to start once, as a RendererStartError with the cause's message", async () => {
		const track = vi.spyOn(analytics, "track");
		harness.canvasError = new RendererStartError(new Error("no context"));

		renderForest();
		await screen.findByText(fallbackMessage);

		expect(trackedErrors(track)).toEqual([{ name: AnalyticsEventName.Error, item: "RendererStartError", detail: "no context" }]);
	});

	it("records an error inside the canvas once, from the error page", async () => {
		const track = vi.spyOn(analytics, "track");
		harness.canvasError = new Error("A frame failed.");

		renderForest();
		await screen.findByRole("heading", { name: "Lost in the Dark" });

		expect(trackedErrors(track)).toEqual([{ name: AnalyticsEventName.Error, item: "Error", detail: "A frame failed." }]);
	});

	it("shows the fallback scene and records the loss when the GPU device is lost", async () => {
		const track = vi.spyOn(analytics, "track");
		renderForest();
		await vi.waitFor(() => expect(useExperienceUiStore.getState().renderer).toBe(RendererBackend.WebGl));
		const onLost = vi.mocked(createRenderer).mock.lastCall?.[2];

		act(() => onLost?.(new RendererLostError("WebGPU", "The GPU was reset.")));

		expect(await screen.findByText(fallbackMessage)).toBeInTheDocument();
		expect(trackedErrors(track)).toEqual([
			{ name: AnalyticsEventName.Error, item: "RendererLostError", detail: "WebGPU device lost: The GPU was reset." },
		]);
	});

	it("shows the error page when the simulation fails to start", async () => {
		harness.runtimeError = new Error("The trail could not be built.");

		renderForest();

		expect(await screen.findByRole("heading", { name: "Lost in the Dark" })).toBeInTheDocument();
		expect(screen.queryByText(fallbackMessage)).not.toBeInTheDocument();
	});

	it("releases the downloads when the renderer falls back", async () => {
		const release = vi.spyOn(AssetLibrary.prototype, "release");
		harness.canvasError = new RendererStartError(new Error("no context"));

		renderForest();
		await screen.findByText(fallbackMessage);

		expect(release).toHaveBeenCalledOnce();
	});

	it("builds no new forest and downloads nothing when reduced motion changes on the fallback scene", async () => {
		harness.canvasError = new RendererStartError(new Error("no context"));
		const params = bareForestParams("?seed=1&test");
		const { rerender } = render(<InteractiveForest params={params} reducedMotion={false} loadElapsed={() => 0} />);
		await screen.findByText(fallbackMessage);
		const built = runtimes().length;

		rerender(<InteractiveForest params={params} reducedMotion loadElapsed={() => 0} />);

		expect(runtimes()).toHaveLength(built);
		expect(vi.mocked(useAssetPreload).mock.lastCall?.[1]).toBe(false);
	});

	it("restarts with the same seed, quality level and developer overrides when reduced motion changes the trail", () => {
		const params = bareForestParams("?test&quality=low", { light: { expandRate: 3 } });
		const { rerender } = render(<InteractiveForest params={params} reducedMotion={false} loadElapsed={() => 0} />);
		const [first] = runtimes();

		rerender(<InteractiveForest params={params} reducedMotion loadElapsed={() => 0} />);

		const restarted = runtimes().at(-1);
		expect(restarted).not.toBe(first);
		expect(restarted?.config.reducedMotion).toBe(true);
		expect(restarted?.config.current.singletrack.jumpChance).toBe(0);
		expect(restarted?.simulation.seed).toBe(first?.simulation.seed);
		expect(restarted?.config.qualityLevel).toBe(QualityLevel.Low);
		expect(restarted?.config.getLayer(ConfigLayerId.Developer)).toEqual({ ...noPlants, light: { expandRate: 3 } });
	});
});
