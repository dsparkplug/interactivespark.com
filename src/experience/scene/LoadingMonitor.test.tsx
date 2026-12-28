import { act, render } from "@testing-library/react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bareForestParams } from "../../test/bareForestParams";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { ModelName } from "../types/Assets";
import { createRuntime } from "./createRuntime";
import { ExperienceContext, type ExperienceRuntime } from "./ExperienceContext";
import { LoadingMonitor } from "./LoadingMonitor";

const harness = vi.hoisted(() => ({ frame: undefined as (() => void) | undefined }));

vi.mock("@react-three/fiber", () => ({
	useFrame: (callback: () => void) => {
		harness.frame = callback;
	},
}));

function runFrames(count: number): void {
	if (!harness.frame)
		throw new Error("No frame callback was registered.");

	for (let i = 0; i < count; i++)
		act(() => harness.frame?.());
}

interface Downloads {
	runtime: ExperienceRuntime;
	settleFrames: number;
	setPending: (count: number) => void;
	setProgress: (progress: number) => void;
}

function monitor(): Downloads {
	const runtime = createRuntime(bareForestParams("?seed=7&test"), false);
	let pending = 0;
	let progress = 0;
	vi.spyOn(runtime.assets, "pending", "get").mockImplementation(() => pending);
	vi.spyOn(runtime.assets, "progress", "get").mockImplementation(() => progress);
	render(<ExperienceContext value={runtime}><LoadingMonitor /></ExperienceContext>);
	return {
		runtime,
		settleFrames: runtime.config.current.ui.loadingSettleFrames,
		setPending: (count) => void (pending = count),
		setProgress: (value) => void (progress = value),
	};
}

describe("LoadingMonitor", () => {
	beforeEach(() => {
		harness.frame = undefined;
		useExperienceUiStore.getState().reset();
	});

	it("shows the download progress as it rises", () => {
		const { setPending, setProgress } = monitor();
		setPending(2);

		setProgress(0.5);
		runFrames(1);

		expect(useExperienceUiStore.getState().loadProgress).toBe(0.5);
	});

	it("never moves the progress back when a new download starts", () => {
		const { setPending, setProgress } = monitor();
		setPending(2);
		setProgress(0.5);
		runFrames(1);

		setProgress(0.25);
		runFrames(1);

		expect(useExperienceUiStore.getState().loadProgress).toBe(0.5);
	});

	it("finishes loading once nothing has been pending for the settle frames", () => {
		const { settleFrames } = monitor();

		runFrames(settleFrames - 1);
		const beforeSettling = useExperienceUiStore.getState().loaded;
		runFrames(1);

		expect(beforeSettling).toBe(false);
		expect(useExperienceUiStore.getState().loaded).toBe(true);
	});

	it("keeps loading while a download is pending", () => {
		const { settleFrames, setPending } = monitor();
		setPending(1);

		runFrames(settleFrames * 2);

		expect(useExperienceUiStore.getState().loaded).toBe(false);
	});

	it("keeps loading while models wait to be drawn, although every download has finished", () => {
		const { runtime, settleFrames } = monitor();
		runtime.loadingWork.add(() => 1);

		runFrames(settleFrames * 2);

		expect(useExperienceUiStore.getState().loaded).toBe(false);
	});

	it("starts the settle count again when a download starts before the forest has settled", () => {
		const { settleFrames, setPending } = monitor();
		runFrames(settleFrames - 1);
		setPending(1);
		runFrames(1);
		setPending(0);

		runFrames(settleFrames - 1);

		expect(useExperienceUiStore.getState().loaded).toBe(false);
	});

	it("leaves the store alone once the forest has loaded", () => {
		const { settleFrames, setProgress } = monitor();
		runFrames(settleFrames);
		const loadedState = useExperienceUiStore.getState();

		setProgress(0.5);
		runFrames(1);

		expect(useExperienceUiStore.getState()).toBe(loadedState);
	});

	it("finishes loading when a model fails to download, because a failure settles it", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
		const runtime = createRuntime(bareForestParams("?seed=7&test", { downloads: { retries: 0 } }), false);
		render(<ExperienceContext value={runtime}><LoadingMonitor /></ExperienceContext>);
		runtime.assets.preload([ModelName.Kangaroo]);
		runFrames(1);
		const whileDownloading = useExperienceUiStore.getState().loaded;

		await vi.waitFor(() => expect(runtime.assets.pending).toBe(0));
		runFrames(runtime.config.current.ui.loadingSettleFrames);

		expect(whileDownloading).toBe(false);
		expect(useExperienceUiStore.getState().loaded).toBe(true);
	});
});
