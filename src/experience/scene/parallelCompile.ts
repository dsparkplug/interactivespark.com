import type { WebGPURenderer } from "three/webgpu";

type CreateRenderPipeline = (renderObject: unknown, promises: Promise<unknown>[] | null) => void;

interface PipelineBackend {
	createRenderPipeline: CreateRenderPipeline;
}

export interface ParallelCompile {
	// How many shaders are still compiling.
	readonly pending: number;
	stop: () => void;
}

function pipelineBackend(renderer: WebGPURenderer): PipelineBackend | null {
	const backend: Partial<PipelineBackend> = renderer.backend as object;
	return typeof backend.createRenderPipeline === "function" ? backend as PipelineBackend : null;
}

// three compiles the shaders of a draw one after another, each holding up the frame, unless it is given a list for the
// promises, as `Renderer.compileAsync` gives it. Giving it one while the loading screen is up compiles them side by
// side, and three leaves out anything whose shader is not ready yet.
export function compileInParallel(renderer: WebGPURenderer, loading: () => boolean): ParallelCompile {
	const backend = pipelineBackend(renderer);
	let pending = 0;
	if (!backend)
		return { pending, stop: () => undefined };

	const compile = backend.createRenderPipeline;
	const settled = (): void => {
		pending--;
	};
	backend.createRenderPipeline = (renderObject, given) => {
		const promises = given ?? (loading() ? [] : null);
		compile.call(backend, renderObject, promises);
		if (given || !promises)
			return;

		pending += promises.length;
		for (const promise of promises)
			promise.then(settled, settled);
	};
	return {
		get pending() {
			return pending;
		},
		stop: () => {
			backend.createRenderPipeline = compile;
		},
	};
}
