// Straight (not premultiplied) sRGB colour and alpha, four values from 0 to 1 per pixel.
export interface PlantImage {
	readonly width: number;
	readonly height: number;
	readonly data: Float32Array;
}

export interface PlantBounds {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface KeyOptions {
	// The most blue, as a share of green, that a part of the plant with no yellow in it can have.
	blue: number;
	// The most red it can have, also as a share of green.
	red: number;
	// How yellow, as (red - blue) / green, a colour is when no blue is left in it. Left out, yellow parts keep their blue.
	yellowest?: number;
	// How yellow anything outside the flowers may be, so that a tint on a leaf does not become a yellow speck.
	leafYellow?: number;
	// How much of the pixel the plant covers when it counts as clear and as solid.
	clear: number;
	solid: number;
}

export interface ThickenOptions {
	// Parts that survive being eroded and grown back by this many pixels are wide, and are left alone.
	opening: number;
	growth: number;
	where?: (x: number, y: number) => boolean;
}

// Points from left to right, in shares of the image's size.
export type Line = readonly (readonly [x: number, y: number])[];

const channels = 4;
const keyBlur = 1;
const darkestGreen = 0.04;
const leastUnmixed = 0.3;
// A flower starts as a patch at least this yellow and this big, and then spreads to its duller edge. A bud is a smaller
// patch, and counts only within reach of a flower.
const flowerYellow = 0.85;
const flowerEdgeYellow = 0.45;
const flowerArea = 120;
const flowerEdge = 5;
const budYellow = 0.55;
const budArea = 30;
const budReach = 90;

export function createImage(width: number, height: number): PlantImage {
	return { width, height, data: new Float32Array(width * height * channels) };
}

export function fromBytes(bytes: Uint8Array, width: number, height: number): PlantImage {
	return { width, height, data: Float32Array.from(bytes, (value) => value / 255) };
}

export function toBytes(image: PlantImage): Uint8Array {
	return Uint8Array.from(image.data, (value) => Math.round(Math.min(1, Math.max(0, value)) * 255));
}

// Equal ends are a mistake in a recipe rather than a hard edge, which would undo the soft edge the cut-off relies on.
function ramp(from: number, to: number, value: number): number {
	if (from === to)
		throw new Error(`A ramp needs two different ends, but both are ${from}.`);
	return Math.min(1, Math.max(0, (value - from) / (to - from)));
}

function toLinear(value: number): number {
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function toSrgb(value: number): number {
	return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
}

// A running mean along one axis. Past the edge, the edge pixel repeats.
function blurLines(values: Float32Array, lines: number, length: number, lineStep: number, step: number, radius: number): Float32Array {
	const blurred = new Float32Array(values.length);
	const clamped = (i: number): number => Math.min(length - 1, Math.max(0, i));
	for (let line = 0; line < lines; line++) {
		const start = line * lineStep;
		let sum = 0;
		for (let i = -radius; i <= radius; i++)
			sum += values[start + clamped(i) * step] ?? 0;
		for (let i = 0; i < length; i++) {
			blurred[start + i * step] = sum / (radius * 2 + 1);
			sum += (values[start + clamped(i + radius + 1) * step] ?? 0) - (values[start + clamped(i - radius) * step] ?? 0);
		}
	}
	return blurred;
}

function blur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
	return blurLines(blurLines(values, height, width, width, 1, radius), width, height, 1, width, radius);
}

// Each pixel's nearest set pixel, or -1 when none is set, by passing nearest neighbours down and then back up.
function nearestSet(mask: Uint8Array, width: number, height: number): Int32Array {
	const nearest = new Int32Array(width * height).fill(-1);
	for (let i = 0; i < mask.length; i++) {
		if (mask[i])
			nearest[i] = i;
	}

	const offer = (x: number, y: number, dx: number, dy: number): void => {
		const fromX = x + dx;
		const fromY = y + dy;
		if (fromX < 0 || fromX >= width || fromY < 0 || fromY >= height)
			return;

		const candidate = nearest[fromY * width + fromX] ?? -1;
		const current = nearest[y * width + x] ?? -1;
		if (candidate >= 0 && (current < 0 || squaredDistance(x, y, candidate, width) < squaredDistance(x, y, current, width)))
			nearest[y * width + x] = candidate;
	};
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			offer(x, y, -1, 0);
			offer(x, y, -1, -1);
			offer(x, y, 0, -1);
			offer(x, y, 1, -1);
		}
		for (let x = width - 1; x >= 0; x--)
			offer(x, y, 1, 0);
	}
	for (let y = height - 1; y >= 0; y--) {
		for (let x = width - 1; x >= 0; x--) {
			offer(x, y, 1, 0);
			offer(x, y, 1, 1);
			offer(x, y, 0, 1);
			offer(x, y, -1, 1);
		}
		for (let x = 0; x < width; x++)
			offer(x, y, -1, 0);
	}
	return nearest;
}

function squaredDistance(x: number, y: number, index: number, width: number): number {
	const dx = x - (index % width);
	const dy = y - Math.floor(index / width);
	return dx * dx + dy * dy;
}

function grow(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
	const nearest = nearestSet(mask, width, height);
	return Uint8Array.from(nearest, (from, i) =>
		from >= 0 && squaredDistance(i % width, Math.floor(i / width), from, width) <= radius * radius ? 1 : 0);
}

function inverse(mask: Uint8Array): Uint8Array {
	return Uint8Array.from(mask, (value) => value ? 0 : 1);
}

function shrink(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
	return inverse(grow(inverse(mask), width, height, radius));
}

function solidMask(image: PlantImage, cutoff: number): Uint8Array {
	return Uint8Array.from({ length: image.width * image.height }, (_, i) => (image.data[i * channels + 3] ?? 0) >= cutoff ? 1 : 0);
}

// The sizes of the separate pieces that show at the cut-off, largest first. Pixels that touch at a corner are joined.
export function pieceSizes(image: PlantImage, cutoff: number): number[] {
	return pieces(solidMask(image, cutoff), image.width, image.height).map((piece) => piece.length).sort((a, b) => b - a);
}

function pieces(mask: Uint8Array, width: number, height: number): number[][] {
	const seen = new Uint8Array(mask.length);
	const found: number[][] = [];
	for (let start = 0; start < mask.length; start++) {
		if (!mask[start] || seen[start])
			continue;

		const piece = [start];
		seen[start] = 1;
		for (let next = 0; next < piece.length; next++) {
			const index = piece[next] ?? 0;
			const x = index % width;
			const y = Math.floor(index / width);
			for (let nearY = Math.max(0, y - 1); nearY <= Math.min(height - 1, y + 1); nearY++) {
				for (let nearX = Math.max(0, x - 1); nearX <= Math.min(width - 1, x + 1); nearX++) {
					const near = nearY * width + nearX;
					if (!mask[near] || seen[near])
						continue;

					seen[near] = 1;
					piece.push(near);
				}
			}
		}
		found.push(piece);
	}
	return found;
}

function keepPieces(mask: Uint8Array, width: number, height: number, keep: (piece: readonly number[]) => boolean): Uint8Array {
	const kept = new Uint8Array(mask.length);
	for (const piece of pieces(mask, width, height)) {
		if (!keep(piece))
			continue;

		for (const index of piece)
			kept[index] = 1;
	}
	return kept;
}

function findFlowers(yellowness: Float32Array, width: number, height: number): Uint8Array {
	const yellowerThan = (limit: number): Uint8Array => Uint8Array.from(yellowness, (value) => value >= limit ? 1 : 0);
	const flowers = keepPieces(yellowerThan(flowerYellow), width, height, (piece) => piece.length >= flowerArea);
	const nearFlower = grow(flowers, width, height, budReach);
	const buds = keepPieces(yellowerThan(budYellow), width, height, (piece) =>
		piece.length >= budArea && piece.some((index) => nearFlower[index]));
	const cores = flowers.map((value, i) => value | (buds[i] ?? 0));
	const edges = yellowerThan(flowerEdgeYellow);
	return grow(cores, width, height, flowerEdge).map((value, i) => value & (edges[i] ?? 0));
}

// Takes out a magenta background and the magenta that bled into the plant. Magenta adds as much red as blue, so red
// minus blue, and green, are the plant's own. They say how yellow each pixel is, and so how much blue it should have.
// Any more is magenta, which is taken from red as well, and its amount says how much background shows through.
export function removeMagenta(image: PlantImage, options: KeyOptions): PlantImage {
	const { width, height, data } = image;
	const pixels = width * height;
	const difference = new Float32Array(pixels);
	const green = new Float32Array(pixels);
	for (let i = 0; i < pixels; i++) {
		difference[i] = (data[i * channels] ?? 0) - (data[i * channels + 2] ?? 0);
		green[i] = data[i * channels + 1] ?? 0;
	}
	const smoothDifference = blur(difference, width, height, keyBlur);
	const smoothGreen = blur(green, width, height, keyBlur);
	const yellowness = smoothDifference.map((value, i) => {
		const level = smoothGreen[i] ?? 0;
		return level < darkestGreen ? 0 : Math.max(0, value / level);
	});
	const flowers = options.leafYellow === undefined ? null : findFlowers(yellowness, width, height);

	const result = createImage(width, height);
	for (let i = 0; i < pixels; i++) {
		const at = i * channels;
		const g = data[at + 1] ?? 0;
		const b = data[at + 2] ?? 0;
		const isFlower = flowers?.[i] === 1;
		const yellow = isFlower ? yellowness[i] ?? 0 : Math.min(yellowness[i] ?? 0, options.leafYellow ?? Infinity);
		const share = options.yellowest === undefined ? options.blue : options.blue * (1 - ramp(0, options.yellowest, yellow));
		const ownBlue = Math.min(b, share * g);
		const magenta = b - ownBlue;
		const cover = 1 - magenta;
		const ownRed = flowers ? ownBlue + yellow * g : Math.max(0, (data[at] ?? 0) - magenta);
		const unmixed = 1 / Math.max(leastUnmixed, cover);
		result.data[at] = Math.min(1, ownRed * unmixed, options.red * g * unmixed);
		result.data[at + 1] = Math.min(1, g * unmixed);
		result.data[at + 2] = Math.min(1, ownBlue * unmixed);
		result.data[at + 3] = ramp(options.clear, options.solid, cover);
	}
	return result;
}

// Sets the faintest pixels of an image with its own transparency to clear, and the nearly solid ones to solid.
export function cleanAlpha(image: PlantImage, clear: number, solid: number): PlantImage {
	return { ...image, data: image.data.map((value, i) => i % channels === 3 ? ramp(clear, solid, value) : value) };
}

// Turns pink parts grey-brown, by limiting blue to a share of green, taking as much from red, and then limiting red.
export function removePink(image: PlantImage, blue: number, red: number): PlantImage {
	const data = image.data.slice();
	for (let at = 0; at < data.length; at += channels) {
		const green = data[at + 1] ?? 0;
		const excess = Math.max(0, (data[at + 2] ?? 0) - blue * green);
		data[at] = Math.min(red * green, Math.max(0, (data[at] ?? 0) - excess));
		data[at + 2] = (data[at + 2] ?? 0) - excess;
	}
	return { ...image, data };
}

// Eases each colour whose brightest channel is over the knee down towards the limit, which keeps its hue and shading.
export function limitBrightness(image: PlantImage, knee: number, limit: number): PlantImage {
	const data = image.data.slice();
	for (let at = 0; at < data.length; at += channels) {
		const brightest = Math.max(data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0);
		if (brightest <= knee)
			continue;

		const scale = (knee + (brightest - knee) * (limit - knee) / (1 - knee)) / brightest;
		for (let channel = 0; channel < 3; channel++)
			data[at + channel] = (data[at + channel] ?? 0) * scale;
	}
	return { ...image, data };
}

// Gives every pixel the colour of the nearest one that is nearly solid, so filtering never picks up a background.
export function spreadColours(image: PlantImage, solid: number): PlantImage {
	const nearest = nearestSet(solidMask(image, solid), image.width, image.height);
	const data = image.data.slice();
	nearest.forEach((from, i) => {
		if (from < 0 || from === i)
			return;

		for (let channel = 0; channel < 3; channel++)
			data[i * channels + channel] = image.data[from * channels + channel] ?? 0;
	});
	return { ...image, data };
}

// Widens only the parts too thin to survive an opening, so leaves and flowers keep their size. It changes alpha alone,
// so it comes after the colours have been spread.
export function thickenThinParts(image: PlantImage, cutoff: number, options: ThickenOptions): PlantImage {
	const { width, height } = image;
	const { opening, growth, where } = options;
	const solid = solidMask(image, cutoff);
	const wide = grow(shrink(solid, width, height, opening), width, height, opening + 1);
	const thin = solid.map((value, i) =>
		value && !wide[i] && (where?.((i % width) / width, Math.floor(i / width) / height) ?? true) ? 1 : 0);
	const nearest = nearestSet(thin, width, height);
	const data = image.data.slice();
	nearest.forEach((from, i) => {
		if (from < 0)
			return;

		const distance = Math.sqrt(squaredDistance(i % width, Math.floor(i / width), from, width));
		const alpha = Math.min(1, Math.max(0, growth + 1 - distance));
		data[i * channels + 3] = Math.max(data[i * channels + 3] ?? 0, alpha);
	});
	return { ...image, data };
}

export function clearAbove(image: PlantImage, line: Line): PlantImage {
	return clearSide(image, line, true);
}

export function clearBelow(image: PlantImage, line: Line): PlantImage {
	return clearSide(image, line, false);
}

function clearSide(image: PlantImage, line: Line, above: boolean): PlantImage {
	const data = image.data.slice();
	for (let x = 0; x < image.width; x++) {
		const limit = heightAt(line, (x + 0.5) / image.width) * image.height;
		for (let y = 0; y < image.height; y++) {
			if (y < limit === above)
				data[(y * image.width + x) * channels + 3] = 0;
		}
	}
	return { ...image, data };
}

function heightAt(line: Line, x: number): number {
	let previous = line[0] ?? [0, 0];
	for (const point of line) {
		if (point[0] >= x && point[0] > previous[0])
			return previous[1] + (point[1] - previous[1]) * (x - previous[0]) / (point[0] - previous[0]);

		previous = point;
	}
	return previous[1];
}

// Lays what shows of another image of the same size over this one, keeping this one's colours.
export function addCover(image: PlantImage, extra: PlantImage): PlantImage {
	const data = image.data.map((value, i) => i % channels === 3 ? Math.max(value, extra.data[i] ?? 0) : value);
	return { ...image, data };
}

interface Span {
	first: number;
	weights: number[];
}

function spans(from: number, to: number): Span[] {
	const scale = from / to;
	return Array.from({ length: to }, (_, i) => {
		const start = i * scale;
		const end = start + scale;
		const first = Math.floor(start);
		const last = Math.min(from, Math.ceil(end - 1e-9));
		const weights = Array.from({ length: last - first }, (_weight, j) =>
			(Math.min(end, first + j + 1) - Math.max(start, first + j)) / scale);
		return { first, weights };
	});
}

// Shrinks by averaging areas, in linear light, with each pixel's colour weighted by how solid it is. Where every pixel
// is clear, their spread colours are averaged evenly.
export function shrinkTo(image: PlantImage, width: number, height: number): PlantImage {
	const result = createImage(width, height);
	const linear = image.data.map((value, i) => i % channels === 3 ? value : toLinear(value));
	const columns = spans(image.width, width);
	const rows = spans(image.height, height);
	rows.forEach((row, y) => {
		columns.forEach((column, x) => {
			const sums = [0, 0, 0];
			const clearSums = [0, 0, 0];
			let alpha = 0;
			row.weights.forEach((rowWeight, j) => {
				column.weights.forEach((columnWeight, k) => {
					const at = ((row.first + j) * image.width + column.first + k) * channels;
					const weight = rowWeight * columnWeight;
					const solid = (linear[at + 3] ?? 0) * weight;
					alpha += solid;
					for (let channel = 0; channel < 3; channel++) {
						sums[channel] = (sums[channel] ?? 0) + (linear[at + channel] ?? 0) * solid;
						clearSums[channel] = (clearSums[channel] ?? 0) + (linear[at + channel] ?? 0) * weight;
					}
				});
			});
			const at = (y * width + x) * channels;
			for (let channel = 0; channel < 3; channel++)
				result.data[at + channel] = toSrgb(alpha > 1e-4 ? (sums[channel] ?? 0) / alpha : clearSums[channel] ?? 0);
			result.data[at + 3] = alpha;
		});
	});
	return result;
}

export function flipVertically(image: PlantImage): PlantImage {
	const row = image.width * channels;
	const data = new Float32Array(image.data.length);
	for (let y = 0; y < image.height; y++)
		data.set(image.data.subarray(y * row, (y + 1) * row), (image.height - 1 - y) * row);
	return { ...image, data };
}

export function coverage(image: PlantImage, cutoff: number): number {
	const solid = solidMask(image, cutoff).reduce((sum, value) => sum + value, 0);
	return solid / (image.width * image.height);
}

// Scales alpha so that as much of the image passes the cut-off as the target, or as near as its pixels allow.
export function keepCoverage(image: PlantImage, cutoff: number, target: number): PlantImage {
	const scaled = (scale: number): PlantImage => ({
		...image,
		data: image.data.map((value, i) => i % channels === 3 ? Math.min(1, value * scale) : value),
	});
	let low = 0;
	let high = 8;
	for (let step = 0; step < 20; step++) {
		const middle = (low + high) / 2;
		if (coverage(scaled(middle), cutoff) < target)
			low = middle;
		else
			high = middle;
	}
	const under = scaled(low);
	const over = scaled(high);
	return target - coverage(under, cutoff) < coverage(over, cutoff) - target ? under : over;
}

// Sets an image in the middle of a square cell, with a clear margin round it that carries on its edge colours.
export function padCell(image: PlantImage, margin: number): PlantImage {
	const width = image.width + margin * 2;
	const height = image.height + margin * 2;
	const result = createImage(width, height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const fromX = Math.min(image.width - 1, Math.max(0, x - margin));
			const fromY = Math.min(image.height - 1, Math.max(0, y - margin));
			const from = (fromY * image.width + fromX) * channels;
			const at = (y * width + x) * channels;
			result.data.set(image.data.subarray(from, from + channels), at);
			if (fromX !== x - margin || fromY !== y - margin)
				result.data[at + 3] = 0;
		}
	}
	return result;
}

export function clearBorder(image: PlantImage, border: number): PlantImage {
	const data = image.data.slice();
	for (let y = 0; y < image.height; y++) {
		for (let x = 0; x < image.width; x++) {
			if (Math.min(x, y, image.width - 1 - x, image.height - 1 - y) < border)
				data[(y * image.width + x) * channels + 3] = 0;
		}
	}
	return { ...image, data };
}

export function paste(target: PlantImage, image: PlantImage, left: number, top: number): void {
	for (let y = 0; y < image.height; y++) {
		const row = image.data.subarray(y * image.width * channels, (y + 1) * image.width * channels);
		target.data.set(row, ((top + y) * target.width + left) * channels);
	}
}

export function crop(image: PlantImage, left: number, top: number, width: number, height: number): PlantImage {
	const result = createImage(width, height);
	for (let y = 0; y < height; y++) {
		const start = ((top + y) * image.width + left) * channels;
		result.data.set(image.data.subarray(start, start + width * channels), y * width * channels);
	}
	return result;
}

// The part of the image that shows at the cut-off, in shares of its size from the top left.
export function visibleBounds(image: PlantImage, cutoff: number): PlantBounds {
	const bounds = { left: 1, top: 1, right: 0, bottom: 0 };
	solidMask(image, cutoff).forEach((solid, i) => {
		if (!solid)
			return;

		const x = i % image.width;
		const y = Math.floor(i / image.width);
		bounds.left = Math.min(bounds.left, x / image.width);
		bounds.top = Math.min(bounds.top, y / image.height);
		bounds.right = Math.max(bounds.right, (x + 1) / image.width);
		bounds.bottom = Math.max(bounds.bottom, (y + 1) / image.height);
	});
	return bounds;
}
