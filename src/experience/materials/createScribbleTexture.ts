import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat } from "three/webgpu";
import { drawScribbles, scribbleColumns, scribbleRows } from "../procedural/scribbleTexture";
import type { ScribbleWidths } from "../types/Scribbles";

const anisotropy = 8;
// How long to draw for, in milliseconds, before letting the page do something else.
const sliceLength = 4;

function nextTask(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

// Draws the scribbles a little at a time, so that the loading screen keeps moving. The slices do not wait for frames,
// which can be slow while the forest loads. Gives null if it is cancelled before it finishes.
export async function createScribbleTexture(
	seed: number,
	tileSize: number,
	widths: ScribbleWidths,
	isCancelled: () => boolean,
): Promise<DataTexture | null> {
	const drawing = drawScribbles(seed, tileSize, widths);
	let sliceEnd = performance.now() + sliceLength;
	let result = drawing.next();
	while (!result.done) {
		if (performance.now() >= sliceEnd) {
			await nextTask();
			sliceEnd = performance.now() + sliceLength;
		}
		if (isCancelled())
			return null;

		result = drawing.next();
	}

	const map = new DataTexture(result.value, tileSize * scribbleColumns, tileSize * scribbleRows, RGFormat);
	map.magFilter = LinearFilter;
	map.minFilter = LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.anisotropy = anisotropy;
	map.needsUpdate = true;
	return map;
}
