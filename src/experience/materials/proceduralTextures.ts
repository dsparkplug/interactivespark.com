import type { CanvasTexture } from "three/webgpu";
import { SeededRandom } from "../procedural/seededRandom";
import { canopyHang } from "../procedural/treeForms";
import { clamp } from "../shared/math";
import { createCanvas, toTexture } from "./canvas";

const size = 256;

export interface Twig {
	startX: number;
	startY: number;
	bendX: number;
	bendY: number;
	endX: number;
	endY: number;
}

function drawGumLeaf(
	context: CanvasRenderingContext2D,
	x: number,
	y: number,
	length: number,
	width: number,
	angle: number,
	shade: number,
): void {
	context.save();
	context.translate(x, y);
	context.rotate(angle);
	context.beginPath();
	context.moveTo(0, 0);
	context.bezierCurveTo(width, length * 0.3, width * 0.6, length * 0.75, width * 0.25, length);
	context.bezierCurveTo(-width * 0.2, length * 0.7, -width * 0.6, length * 0.3, 0, 0);
	const tone = Math.round(150 + shade * 80);
	context.fillStyle = `rgb(${tone}, ${tone + 8}, ${tone - 12})`;
	context.fill();
	context.restore();
}

// Narrow, sickle-shaped gum leaves hanging from fine twigs, drawn in greyscale so the material can tint them.
export function createLeafTexture(seed: number): CanvasTexture {
	const { canvas, context } = createCanvas(size);
	const random = new SeededRandom(seed);
	const twig: Twig = { startX: 0, startY: 0, bendX: 0, bendY: 0, endX: 0, endY: 0 };
	context.strokeStyle = "rgb(150, 140, 130)";
	context.lineCap = "round";
	drawTwigStub(context, size, 3);
	for (let index = 0; index < 5; index++) {
		fanTwig(random, size, index, 5, 40, 65, twig);
		context.lineWidth = 2;
		strokeTwig(context, twig);

		for (let leaf = 0; leaf < 9; leaf++) {
			const t = (leaf + 0.5) / 9;
			drawGumLeaf(
				context,
				twigX(twig, t),
				twigY(twig, t),
				random.range(38, 62),
				random.range(7, 11),
				random.range(-0.6, 0.6),
				random.next(),
			);
		}
	}
	return toTexture(canvas);
}

// Plans one of a spray's twigs on a leaf card. Every twig leaves from the point the card hangs from its branch,
// reaches out to one side and droops, and ends far enough inside the canvas for its leaves to fit.
export function fanTwig(
	random: SeededRandom,
	canvasSize: number,
	index: number,
	count: number,
	sideMargin: number,
	bottomMargin: number,
	out: Twig,
): Twig {
	const hangX = canvasSize / 2;
	const hangY = canvasSize * canopyHang;
	const angle = ((index + random.next()) / count - 0.5) * 2.2;
	const reach = random.range(0.65, 1) * canvasSize * 0.7;
	const jitter = canvasSize * 0.01;
	out.startX = hangX + random.range(-jitter, jitter);
	out.startY = hangY + random.range(-jitter, jitter);
	out.bendX = hangX + Math.sin(angle) * reach * 0.6;
	out.bendY = hangY + reach * 0.15;
	out.endX = clamp(hangX + Math.sin(angle) * reach * 0.7, sideMargin, canvasSize - sideMargin);
	out.endY = Math.min(canvasSize - bottomMargin, hangY + reach * (0.55 + 0.45 * Math.cos(angle)));
	return out;
}

export function twigX(twig: Twig, t: number): number {
	return (1 - t) * (1 - t) * twig.startX + 2 * (1 - t) * t * twig.bendX + t * t * twig.endX;
}

export function twigY(twig: Twig, t: number): number {
	return (1 - t) * (1 - t) * twig.startY + 2 * (1 - t) * t * twig.bendY + t * t * twig.endY;
}

export function strokeTwig(context: CanvasRenderingContext2D, twig: Twig): void {
	context.beginPath();
	context.moveTo(twig.startX, twig.startY);
	context.quadraticCurveTo(twig.bendX, twig.bendY, twig.endX, twig.endY);
	context.stroke();
}

// The end of the branch where the spray's twigs meet, so they read as joined rather than crossing.
export function drawTwigStub(context: CanvasRenderingContext2D, canvasSize: number, width: number): void {
	const hangX = canvasSize / 2;
	const hangY = canvasSize * canopyHang;
	context.lineWidth = width;
	context.beginPath();
	context.moveTo(hangX, hangY - canvasSize * 0.02);
	context.lineTo(hangX, hangY + canvasSize * 0.03);
	context.stroke();
}

// A tuft of tapering blades rising from the bottom edge.
export function createGrassTexture(seed: number): CanvasTexture {
	const { canvas, context } = createCanvas(size);
	const random = new SeededRandom(seed);
	for (let blade = 0; blade < 34; blade++) {
		const baseX = size * 0.5 + random.range(-size * 0.28, size * 0.28);
		const height = random.range(size * 0.45, size * 0.98);
		const lean = random.range(-size * 0.22, size * 0.22);
		const width = random.range(2.5, 5);
		const tone = Math.round(140 + random.next() * 90);
		context.fillStyle = `rgb(${tone}, ${tone}, ${tone - 20})`;
		context.beginPath();
		context.moveTo(baseX - width, size);
		context.quadraticCurveTo(baseX + lean * 0.4, size - height * 0.6, baseX + lean, size - height);
		context.quadraticCurveTo(baseX + lean * 0.4 + width, size - height * 0.6, baseX + width, size);
		context.closePath();
		context.fill();
	}
	return toTexture(canvas);
}
