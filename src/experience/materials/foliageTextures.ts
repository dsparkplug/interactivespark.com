import type { CanvasTexture } from "three/webgpu";
import bladeAtlas from "../assets/files/textures/blades.json";
import { SeededRandom } from "../procedural/seededRandom";
import { createCanvas, toTexture } from "./canvas";
import { drawTwigStub, fanTwig, strokeTwig, type Twig, twigX, twigY } from "./proceduralTextures";

const size = 512;
const { cellWidth: bladeCellWidth, cellHeight: bladeCellHeight, count: bladeCount } = bladeAtlas;
const broadBlades = [1, 2, 4, 5, 6];
const grassBlades = 26;
const twigs = 5;
const leavesPerTwig = 10;

// Draws one blade from the atlas, its base at the current origin and its tip along -Y, rotated by angle.
function drawBlade(
	context: CanvasRenderingContext2D,
	blades: HTMLImageElement,
	index: number,
	x: number,
	y: number,
	length: number,
	width: number,
	angle: number,
	brightness: number,
): void {
	context.save();
	context.translate(x, y);
	context.rotate(angle);
	context.filter = `brightness(${brightness})`;
	context.drawImage(blades, index * bladeCellWidth, 0, bladeCellWidth, bladeCellHeight, -width / 2, -length, width, length);
	context.restore();
}

// A tussock: photographed blades fanning up from the bottom edge.
export function composeGrassTuft(blades: HTMLImageElement, seed: number): CanvasTexture {
	const { canvas, context } = createCanvas(size);
	const random = new SeededRandom(seed);
	for (let i = 0; i < grassBlades; i++) {
		const length = random.range(size * 0.4, size * 0.98);
		const width = length * (bladeCellWidth / bladeCellHeight) * random.range(0.55, 0.9);
		const lean = random.range(-0.5, 0.5);
		drawBlade(
			context,
			blades,
			random.int(0, bladeCount - 1),
			size / 2 + random.range(-size * 0.2, size * 0.2),
			size,
			length,
			width,
			lean,
			random.range(0.7, 1.15),
		);
	}
	return toTexture(canvas);
}

// A spray of gum leaves: fine twigs hung with narrow, drooping leaves, the characteristic eucalypt habit.
export function composeGumLeaves(blades: HTMLImageElement, seed: number): CanvasTexture {
	const { canvas, context } = createCanvas(size);
	const random = new SeededRandom(seed);
	const twig: Twig = { startX: 0, startY: 0, bendX: 0, bendY: 0, endX: 0, endY: 0 };
	context.strokeStyle = "rgb(120, 112, 104)";
	context.lineCap = "round";
	drawTwigStub(context, size, 5);
	for (let index = 0; index < twigs; index++) {
		fanTwig(random, size, index, twigs, 80, 140, twig);
		context.lineWidth = random.range(2, 3.5);
		strokeTwig(context, twig);

		for (let leaf = 0; leaf < leavesPerTwig; leaf++) {
			const t = (leaf + random.next()) / leavesPerTwig;
			const length = random.range(70, 135);
			const width = length * random.range(0.12, 0.18);
			const hang = Math.PI + random.range(-0.55, 0.55);
			drawBlade(
				context,
				blades,
				random.pick(broadBlades),
				twigX(twig, t),
				twigY(twig, t),
				length,
				width,
				hang,
				random.range(0.8, 1.2),
			);
		}
	}
	return toTexture(canvas);
}
