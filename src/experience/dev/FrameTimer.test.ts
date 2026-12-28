import type { WebGPURenderer } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { FrameTimer, gpuFrameTime } from "./FrameTimer";

function fakeRenderer(endTimer: () => Promise<{ delta: number } | null>) {
	const backend = { beginTimer: vi.fn(() => ({})), endTimer: vi.fn(endTimer) };
	const renderer = { _initialized: true, backend, info: { render: {} } } as unknown as WebGPURenderer;
	return { backend, renderer };
}

describe("FrameTimer", () => {
	it("records the GPU time between the start and end of a frame", async () => {
		const { renderer } = fakeRenderer(() => Promise.resolve({ delta: 9.1 }));
		const timer = new FrameTimer(renderer);

		timer.begin();
		const before = gpuFrameTime(renderer);
		timer.end();

		expect(before).toBe(0);
		await vi.waitFor(() => expect(gpuFrameTime(renderer)).toBe(9.1));
	});

	it("stays at zero on a device without timestamp queries", async () => {
		const { backend, renderer } = fakeRenderer(() => Promise.resolve(null));
		const timer = new FrameTimer(renderer);

		timer.begin();
		timer.end();
		await backend.endTimer.mock.results[0]?.value;

		expect(gpuFrameTime(renderer)).toBe(0);
	});

	it("stops measuring once reading a time back fails", async () => {
		const { backend, renderer } = fakeRenderer(() => Promise.reject(new Error("device lost")));
		const timer = new FrameTimer(renderer);

		timer.begin();
		timer.end();
		await new Promise((resolve) => setTimeout(resolve, 0));
		timer.begin();

		expect(backend.beginTimer).toHaveBeenCalledTimes(1);
	});

	it("ignores an end without a beginning", () => {
		const { backend, renderer } = fakeRenderer(() => Promise.resolve(null));

		new FrameTimer(renderer).end();

		expect(backend.endTimer).not.toHaveBeenCalled();
	});
});
