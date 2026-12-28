import { CanvasTexture, LinearMipmapLinearFilter, SRGBColorSpace } from "three/webgpu";

export function createCanvas(size: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const context = canvas.getContext("2d");
	if (!context)
		throw new Error("A 2D canvas is required to draw foliage textures.");

	return { canvas, context };
}

export function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	return texture;
}
