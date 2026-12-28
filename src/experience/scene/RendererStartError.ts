// The browser could not start a renderer for the forest's canvas, so the forest shows the fallback scene in its place.
export class RendererStartError extends Error {
	override name = "RendererStartError";

	constructor(cause: unknown) {
		super(cause instanceof Error ? cause.message : String(cause), { cause });
	}
}
