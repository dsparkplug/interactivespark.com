import { clamp } from "../shared/math";
import type { ScribblePoint, ScribbleWidths } from "../types/Scribbles";
import { createScribbleGroup, scribblePatch } from "./scribbles";
import { SeededRandom } from "./seededRandom";

// The texture is a grid of square tiles, each a patch of bark with its own group of tracks.
export const scribbleColumns = 4;
export const scribbleRows = 2;
// How many tracks each tile's group has. Scribbles are sparse on some real trees and crowded on others.
const groupSizes = tileGroupSizes([1, 2, 3, 3, 4, 4, 5, 5]);

// The first channel is the distance inside a track's edge, from this far outside at 0 to this far inside at 1, in
// millimetres of bark at life size. The edge is in the middle. The second is how much of the texel a track covers.
export const scribbleReach = 2;
export const scribbleChannels = 2;
const maxByte = 255;
// A track thinner than this, in texels, would be broken up, so it is drawn a little wider.
const minHalfWidth = 0.75;
const segmentsPerStep = 150;
const texelsPerStep = 2 ** 17;

// A size for a tile past the last would be drawn outside the texture, and a missing one would leave its tile bare.
export function tileGroupSizes(sizes: readonly number[]): readonly number[] {
	const tiles = scribbleColumns * scribbleRows;
	if (sizes.length !== tiles)
		throw new Error(`The scribble texture has ${tiles} tiles, so it needs ${tiles} group sizes, but it has ${sizes.length}.`);
	return sizes;
}

// Draws every tile's tracks in short steps and returns the texture's bytes. Each segment only visits the texels within
// its reach.
export function* drawScribbles(seed: number, tileSize: number, widths: ScribbleWidths): Generator<void, Uint8Array<ArrayBuffer>> {
	const width = tileSize * scribbleColumns;
	const height = tileSize * scribbleRows;
	const texel = scribblePatch / tileSize;
	const inside = new Float32Array(width * height).fill(-scribbleReach);
	const random = new SeededRandom(seed);
	let segments = 0;
	for (const [tile, size] of groupSizes.entries()) {
		const left = (tile % scribbleColumns) * tileSize;
		const low = Math.floor(tile / scribbleColumns) * tileSize;
		for (const track of createScribbleGroup(random, size, widths)) {
			for (let i = 1; i < track.length; i++) {
				const from = track[i - 1];
				const to = track[i];
				if (from && to)
					drawSegment(inside, width, left, low, tileSize, texel, from, to);
				segments++;
				if (segments % segmentsPerStep === 0)
					yield;
			}
		}
	}
	yield;

	const bytes = new Uint8Array(width * height * scribbleChannels);
	for (let i = 0; i < inside.length; i++) {
		const distance = inside[i] ?? -scribbleReach;
		bytes[i * scribbleChannels] = Math.round((0.5 + distance / (scribbleReach * 2)) * maxByte);
		bytes[i * scribbleChannels + 1] = Math.round(clamp(0.5 + distance / texel, 0, 1) * maxByte);
		if (i % texelsPerStep === texelsPerStep - 1)
			yield;
	}
	return bytes;
}

function drawSegment(
	inside: Float32Array,
	width: number,
	left: number,
	low: number,
	tileSize: number,
	texel: number,
	from: ScribblePoint,
	to: ScribblePoint,
): void {
	const halfWidth = Math.max(from.halfWidth, to.halfWidth, minHalfWidth * texel);
	const reach = halfWidth + scribbleReach;
	const alongX = to.x - from.x;
	const alongY = to.y - from.y;
	const lengthSquared = alongX * alongX + alongY * alongY || 1;
	const firstX = Math.max(0, Math.floor((Math.min(from.x, to.x) - reach) / texel));
	const lastX = Math.min(tileSize - 1, Math.ceil((Math.max(from.x, to.x) + reach) / texel));
	const firstY = Math.max(0, Math.floor((Math.min(from.y, to.y) - reach) / texel));
	const lastY = Math.min(tileSize - 1, Math.ceil((Math.max(from.y, to.y) + reach) / texel));
	for (let y = firstY; y <= lastY; y++) {
		const offsetY = (y + 0.5) * texel - from.y;
		for (let x = firstX; x <= lastX; x++) {
			const offsetX = (x + 0.5) * texel - from.x;
			const t = clamp((offsetX * alongX + offsetY * alongY) / lengthSquared, 0, 1);
			const awayX = offsetX - alongX * t;
			const awayY = offsetY - alongY * t;
			const distance = Math.min(halfWidth - Math.sqrt(awayX * awayX + awayY * awayY), scribbleReach);
			const index = (low + y) * width + left + x;
			if (distance > (inside[index] ?? 0))
				inside[index] = distance;
		}
	}
}
