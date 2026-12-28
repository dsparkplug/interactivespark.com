// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RendererBackend, RendererPreference } from "../types/RendererBackend";
import { createRenderer } from "./createRenderer";
import { RendererLostError } from "./RendererLostError";
import { RendererStartError } from "./RendererStartError";

const fake = vi.hoisted(() => ({
	startFailure: undefined as Error | undefined,
	stopDrawing: vi.fn(),
	backend: {},
}));

vi.mock("three/webgpu", () => ({
	WebGPURenderer: class {
		backend = fake.backend;
		onDeviceLost = fake.stopDrawing;

		init(): Promise<void> {
			return fake.startFailure ? Promise.reject(fake.startFailure) : Promise.resolve();
		}
	},
}));

vi.mock("../materials/ShapedLightNode", () => ({ registerShapedLight: vi.fn() }));
vi.mock("../materials/FireLight", () => ({ registerFireLight: vi.fn() }));

const lossInfo = { api: "WebGL" as const, message: "Context lost by the driver.", reason: null, originalEvent: undefined };

describe("createRenderer", () => {
	beforeEach(() => {
		fake.startFailure = undefined;
		fake.stopDrawing.mockClear();
		fake.backend = {};
	});

	it("marks a renderer that fails to start as the browser's failure, keeping the cause", async () => {
		fake.startFailure = new Error("Context creation failed.");

		const failure = createRenderer(document.createElement("canvas"), RendererPreference.WebGl, vi.fn());

		await expect(failure).rejects.toBeInstanceOf(RendererStartError);
		await expect(failure).rejects.toHaveProperty("cause", fake.startFailure);
	});

	it("reports a lost device as a RendererLostError naming the API and the browser's message", async () => {
		const onLost = vi.fn();
		const { renderer } = await createRenderer(document.createElement("canvas"), RendererPreference.WebGl, onLost);

		renderer.onDeviceLost(lossInfo);

		expect(onLost).toHaveBeenCalledOnce();
		expect(onLost.mock.calls[0]?.[0]).toBeInstanceOf(RendererLostError);
		expect(onLost.mock.calls[0]?.[0]).toHaveProperty("message", "WebGL device lost: Context lost by the driver.");
	});

	it("still lets three stop drawing when the device is lost", async () => {
		const { renderer } = await createRenderer(document.createElement("canvas"), RendererPreference.WebGl, vi.fn());

		renderer.onDeviceLost(lossInfo);

		expect(fake.stopDrawing).toHaveBeenCalledWith(lossInfo);
	});

	it("releases the canvas's WebGL context when React Three Fiber asks, once the renderer is disposed", async () => {
		const loseContext = vi.fn();
		const canvas = document.createElement("canvas");
		vi.spyOn(canvas, "getContext").mockReturnValue({ getExtension: () => ({ loseContext }) } as unknown as WebGL2RenderingContext);

		const { renderer } = await createRenderer(canvas, RendererPreference.WebGl, vi.fn());
		expect(loseContext).not.toHaveBeenCalled();
		(renderer as unknown as { forceContextLoss: () => void }).forceContextLoss();

		expect(loseContext).toHaveBeenCalledOnce();
	});

	it("has no context to release on WebGPU", async () => {
		fake.backend = { isWebGPUBackend: true };

		const { renderer, backend } = await createRenderer(document.createElement("canvas"), RendererPreference.Auto, vi.fn());

		expect(backend).toBe(RendererBackend.WebGpu);
		expect(renderer).not.toHaveProperty("forceContextLoss");
	});
});
