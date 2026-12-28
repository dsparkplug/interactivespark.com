import { WebGPURenderer } from "three/webgpu";
import { registerFireLight } from "../materials/FireLight";
import { registerShapedLight } from "../materials/ShapedLightNode";
import { RendererBackend, RendererPreference } from "../types/RendererBackend";
import { RendererLostError } from "./RendererLostError";
import { RendererStartError } from "./RendererStartError";

function supportsWebGpu(): boolean {
	return typeof navigator !== "undefined" && "gpu" in navigator;
}

function releaseContext(context: WebGL2RenderingContext | null): void {
	context?.getExtension("WEBGL_lose_context")?.loseContext();
}

function supportsWebGl2(): boolean {
	try {
		const context = document.createElement("canvas").getContext("webgl2");
		releaseContext(context);
		return context !== null;
	} catch {
		return false;
	}
}

export function canRender(preference: RendererPreference): boolean {
	if (preference === RendererPreference.WebGl)
		return supportsWebGl2();
	return supportsWebGpu() || supportsWebGl2();
}

export async function createRenderer(
	canvas: HTMLCanvasElement,
	preference: RendererPreference,
	onLost: (error: RendererLostError) => void,
): Promise<{ renderer: WebGPURenderer; backend: RendererBackend }> {
	const forceWebGL = preference === RendererPreference.WebGl || !supportsWebGpu();
	let renderer: WebGPURenderer;
	try {
		renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL, powerPreference: "high-performance" });
		await renderer.init();
	} catch (error) {
		throw new RendererStartError(error);
	}
	registerShapedLight();
	registerFireLight();

	// Both backends report a lost device or context here. three's own handler logs it and stops all drawing.
	const stopDrawing = renderer.onDeviceLost.bind(renderer);
	renderer.onDeviceLost = (info) => {
		stopDrawing(info);
		onLost(new RendererLostError(info.api, info.message));
	};

	if ("isWebGPUBackend" in renderer.backend)
		return { renderer, backend: RendererBackend.WebGpu };

	// three releases a WebGL context only when it made the canvas itself. React Three Fiber calls this method, which
	// only three's older WebGL renderer has, once it has disposed of the renderer as the forest unmounts.
	Object.assign(renderer, { forceContextLoss: () => releaseContext(canvas.getContext("webgl2")) });
	return { renderer, backend: RendererBackend.WebGl };
}
