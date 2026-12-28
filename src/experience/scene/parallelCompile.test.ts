import type { WebGPURenderer } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { compileInParallel } from "./parallelCompile";

interface FakeBackend {
	createRenderPipeline: (renderObject: unknown, promises: Promise<unknown>[] | null) => void;
}

function rendererWith(backend: object): WebGPURenderer {
	return { backend } as unknown as WebGPURenderer;
}

// A backend whose shaders finish compiling when told to, and which records how each was asked for.
function fakeBackend(): { backend: FakeBackend; given: (Promise<unknown>[] | null)[]; finish: (() => void)[] } {
	const given: (Promise<unknown>[] | null)[] = [];
	const finish: (() => void)[] = [];
	const backend: FakeBackend = {
		createRenderPipeline: (_renderObject, promises) => {
			given.push(promises);
			promises?.push(new Promise<void>((resolve) => finish.push(resolve)));
		},
	};
	return { backend, given, finish };
}

describe("compileInParallel", () => {
	it("counts each shader asked for behind the loading screen until it has compiled", async () => {
		const { backend, finish } = fakeBackend();
		const compile = compileInParallel(rendererWith(backend), () => true);
		backend.createRenderPipeline({}, null);
		backend.createRenderPipeline({}, null);
		const asked = compile.pending;

		finish[0]?.();
		await vi.waitFor(() => expect(compile.pending).toBe(1));

		expect(asked).toBe(2);
	});

	it("compiles at once when loading is over, so nothing drawn for the visitor is left out", () => {
		const { backend, given } = fakeBackend();
		const compile = compileInParallel(rendererWith(backend), () => false);

		backend.createRenderPipeline({}, null);

		expect(given).toEqual([null]);
		expect(compile.pending).toBe(0);
	});

	it("leaves a caller that waits for its own shaders to do so", () => {
		const { backend, given } = fakeBackend();
		const compile = compileInParallel(rendererWith(backend), () => true);
		const own: Promise<unknown>[] = [];

		backend.createRenderPipeline({}, own);

		expect(given[0]).toBe(own);
		expect(compile.pending).toBe(0);
	});

	it("gives the backend its own method back when stopped", () => {
		const { backend, given } = fakeBackend();
		const compile = compileInParallel(rendererWith(backend), () => true);

		compile.stop();
		backend.createRenderPipeline({}, null);

		expect(given).toEqual([null]);
	});

	it("does nothing to a backend that compiles another way", () => {
		const compile = compileInParallel(rendererWith({}), () => true);

		expect(compile.pending).toBe(0);
		expect(() => compile.stop()).not.toThrow();
	});
});
