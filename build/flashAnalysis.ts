// Measures a recording against WCAG 2.3.1's general flash and red flash thresholds. A flash is a pair of opposing
// transitions, and a page fails when any area the size of a quarter of a 10 degree field of view flashes more than
// three times in a second. Each area is a rectangle of that size, read as its mean, which slightly under-reads a flash
// whose shape does not fill the rectangle.

export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

// The mean relative luminance and saturated red of each area in one frame.
export interface FrameReading {
	luminance: Float64Array;
	red: Float64Array;
}

export interface FlashResult {
	// The most transitions in any one second, in any area. Two transitions make one flash.
	generalTransitions: number;
	redTransitions: number;
	// The largest change in any area within any one second, whether or not it counts as a transition, for the margin.
	largestLuminanceChange: number;
	largestRedChange: number;
	passes: boolean;
}

// WCAG's thresholds: a 10% change in relative luminance while the darker state is below 0.8, and a change of more
// than 20 in (R - G - B) x 320 where red makes up at least 80% of the colour.
const luminanceChange = 0.1;
const darkerBelow = 0.8;
const redChange = 20;
const redShare = 0.8;
const redScale = 320;
const transitionsAllowed = 6;

function linear(channel: number): number {
	const value = channel / 255;
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

const linearTable = Float64Array.from({ length: 256 }, (_, channel) => linear(channel));

export function relativeLuminance(r: number, g: number, b: number): number {
	return 0.2126 * (linearTable[r] ?? 0) + 0.7152 * (linearTable[g] ?? 0) + 0.0722 * (linearTable[b] ?? 0);
}

export function saturatedRed(r: number, g: number, b: number): number {
	const sum = r + g + b;
	if (sum === 0 || r / sum < redShare)
		return 0;
	return Math.max(0, (r - g - b) / 255) * redScale;
}

// Rectangles of the given size laid across the frame at the given stride, with the last row and column against the
// far edges so the whole frame is covered.
export function flashAreas(frameWidth: number, frameHeight: number, width: number, height: number, stride: number): Rect[] {
	const starts = (size: number, span: number): number[] => {
		const last = Math.max(0, span - size);
		const values: number[] = [];
		for (let start = 0; start < last; start += stride)
			values.push(start);
		values.push(last);
		return values;
	};
	return starts(height, frameHeight).flatMap((y) => starts(width, frameWidth).map((x) => ({ x, y, width, height })));
}

function summedArea(values: Float64Array, width: number, height: number): Float64Array {
	const sums = new Float64Array((width + 1) * (height + 1));
	for (let y = 0; y < height; y++) {
		let row = 0;
		for (let x = 0; x < width; x++) {
			row += values[y * width + x] ?? 0;
			sums[(y + 1) * (width + 1) + x + 1] = (sums[y * (width + 1) + x + 1] ?? 0) + row;
		}
	}
	return sums;
}

function areaMean(sums: Float64Array, stride: number, area: Rect): number {
	const at = (x: number, y: number): number => sums[y * stride + x] ?? 0;
	const right = area.x + area.width;
	const bottom = area.y + area.height;
	const total = at(right, bottom) - at(area.x, bottom) - at(right, area.y) + at(area.x, area.y);
	return total / (area.width * area.height);
}

// Reads one frame of packed RGB or RGBA pixels.
export function readFrame(pixels: Uint8Array, width: number, height: number, channels: number, areas: readonly Rect[]): FrameReading {
	const luminance = new Float64Array(width * height);
	const red = new Float64Array(width * height);
	for (let index = 0; index < width * height; index++) {
		const r = pixels[index * channels] ?? 0;
		const g = pixels[index * channels + 1] ?? 0;
		const b = pixels[index * channels + 2] ?? 0;
		luminance[index] = relativeLuminance(r, g, b);
		red[index] = saturatedRed(r, g, b);
	}
	const luminanceSums = summedArea(luminance, width, height);
	const redSums = summedArea(red, width, height);
	return {
		luminance: Float64Array.from(areas, (area) => areaMean(luminanceSums, width + 1, area)),
		red: Float64Array.from(areas, (area) => areaMean(redSums, width + 1, area)),
	};
}

// Follows the series from extreme to extreme, ignoring any reversal smaller than the threshold, so a slow fade counts
// as one transition however many frames it takes. A transition counts only if its darker end is below darkerLimit, and
// is placed at the frame where it reaches its far extreme.
export function findTransitions(series: ArrayLike<number>, threshold: number, darkerLimit: number): number[] {
	const frames: number[] = [];
	if (series.length === 0)
		return frames;

	const first = series[0] ?? 0;
	let low = first;
	let high = first;
	let direction = 0;
	let pivot = first;
	let extreme = first;
	let extremeAt = 0;
	const confirm = (): void => {
		if (Math.min(pivot, extreme) < darkerLimit)
			frames.push(extremeAt);
	};

	for (let frame = 1; frame < series.length; frame++) {
		const value = series[frame] ?? 0;
		if (direction === 0) {
			low = Math.min(low, value);
			high = Math.max(high, value);
			if (value - low >= threshold || high - value >= threshold) {
				direction = value - low >= threshold ? 1 : -1;
				pivot = direction === 1 ? low : high;
				extreme = value;
				extremeAt = frame;
			}
		} else if ((value - extreme) * direction > 0) {
			extreme = value;
			extremeAt = frame;
		} else if ((extreme - value) * direction >= threshold) {
			confirm();
			pivot = extreme;
			direction = -direction;
			extreme = value;
			extremeAt = frame;
		}
	}
	if (direction !== 0)
		confirm();
	return frames;
}

// The largest difference between two values no more than the span apart.
export function largestChange(series: ArrayLike<number>, span: number): number {
	let largest = 0;
	for (let start = 0; start < series.length; start++) {
		let low = series[start] ?? 0;
		let high = low;
		for (let frame = start + 1; frame < Math.min(series.length, start + span + 1); frame++) {
			const value = series[frame] ?? 0;
			low = Math.min(low, value);
			high = Math.max(high, value);
		}
		largest = Math.max(largest, high - low);
	}
	return largest;
}

// The most of the given frames that fall within any span of one second.
export function mostInOneSecond(frames: readonly number[], framesPerSecond: number): number {
	let most = 0;
	let start = 0;
	for (let end = 0; end < frames.length; end++) {
		while ((frames[end] ?? 0) - (frames[start] ?? 0) >= framesPerSecond)
			start++;
		most = Math.max(most, end - start + 1);
	}
	return most;
}

export function analyseFlashes(readings: readonly FrameReading[], framesPerSecond: number): FlashResult {
	const areaCount = readings[0]?.luminance.length ?? 0;
	const result: FlashResult = {
		generalTransitions: 0,
		redTransitions: 0,
		largestLuminanceChange: 0,
		largestRedChange: 0,
		passes: true,
	};
	for (let area = 0; area < areaCount; area++) {
		const luminance = readings.map((reading) => reading.luminance[area] ?? 0);
		const red = readings.map((reading) => reading.red[area] ?? 0);
		const general = findTransitions(luminance, luminanceChange, darkerBelow);
		const redFlashes = findTransitions(red, redChange, Number.POSITIVE_INFINITY);
		result.generalTransitions = Math.max(result.generalTransitions, mostInOneSecond(general, framesPerSecond));
		result.redTransitions = Math.max(result.redTransitions, mostInOneSecond(redFlashes, framesPerSecond));
		result.largestLuminanceChange = Math.max(result.largestLuminanceChange, largestChange(luminance, framesPerSecond));
		result.largestRedChange = Math.max(result.largestRedChange, largestChange(red, framesPerSecond));
	}
	result.passes = result.generalTransitions <= transitionsAllowed && result.redTransitions <= transitionsAllowed;
	return result;
}
