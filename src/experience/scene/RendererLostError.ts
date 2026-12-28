// The GPU device or WebGL context stopped working after the renderer started, so the forest shows the fallback scene.
export class RendererLostError extends Error {
	override name = "RendererLostError";

	constructor(api: string, message: string) {
		super(`${api} device lost: ${message}`);
	}
}
