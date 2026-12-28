import type { ExperienceConfig } from "../config/schema";
import { clamp } from "../shared/math";
import type { ForestChunk, RockInstance, SignInstance, TimberInstance } from "../types/ForestChunk";
import { SignShape } from "../types/SignShape";
import { TrailDifficulty } from "../types/TrailDifficulty";
import type { GroundSurface } from "./GroundSurface";
import { rockFormCount } from "./rockForms";
import type { SeededRandom } from "./seededRandom";
import type { TrailSample } from "./TrailCurve";
import { type Boardwalk, boardwalkLimit, type SingletrackSettings } from "./TrailProfile";
import { yawAlong } from "./yawAlong";

const rootBury = 0.35;
const treadRockBury = 0.45;
const gardenRockBury = 0.3;
const rootCrossing = 0.6;
const plankWidth = 0.14;
const plankGap = 0.02;
const plankThickness = 0.045;
const stringerDepth = 0.18;
const stringerWidth = 0.08;
const stringerInset = 0.12;
const postSpacing = 2.5;
const postSize = 0.1;
const postBury = 0.3;
const shortestPost = 0.15;
const markerPostSize = 0.09;
const markerPostBury = 0.3;
// Posts stand on end, so their length runs along local X like every other timber and the wood grain follows it.
const standing = Math.PI / 2;
const plateWidth = 0.16;
const plateHeight = 0.22;
const plateDepth = 0.015;
const plateDrop = 0.03;
const pieceGap = 0.002;
const symbolSize = 0.075;
const symbolRise = 0.045;
const arrowSize = 0.08;
const arrowDrop = 0.05;
const turnLookAhead = 8;
const gentleTurn = 0.35;
const sharpTurn = 0.9;
// The most marker pieces of one shape a chunk can hold.
export const markersPerChunk = 1;
const scratch: TrailSample = { x: 0, z: 0, heading: 0 };

type FeatureConfig = Pick<ExperienceConfig, "singletrack" | "palette">;

function hexColour(hex: string): number {
	return Number.parseInt(hex.slice(1), 16);
}

// The most timber one chunk can need: for each boardwalk, its planks, two stringers per span between its posts and
// a pair of posts at each end of every span.
export function timberCapacity(settings: SingletrackSettings, chunkLength: number): number {
	const spans = Math.ceil(settings.bridgeLength / postSpacing);
	const perBoardwalk = Math.ceil(settings.bridgeLength / (plankWidth + plankGap)) + 2 * spans + 2 * (spans + 1);
	return boardwalkLimit(settings, chunkLength) * perBoardwalk;
}

// The most rocks the trail itself can add to one chunk.
export function treadRockCapacity(settings: SingletrackSettings): number {
	return settings.treadRocksPerChunk + settings.rockGardenRocks;
}

// Roots crossing the tread. Each runs roughly across the trail, follows the slope between its two ends, and is
// partly buried.
function placeRoots(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, settings: SingletrackSettings): void {
	const halfWidth = settings.width / 2;
	for (let i = 0; i < settings.rootsPerChunk; i++) {
		const along = random.range(chunk.start, chunk.end);
		const offset = random.range(-halfWidth * 0.6, halfWidth * 0.6);
		const turn = random.range(-rootCrossing, rootCrossing);
		const length = random.range(settings.rootLengthMin, settings.rootLengthMax);
		const radius = random.range(settings.rootRadiusMin, settings.rootRadiusMax);
		const flip = random.chance(0.5) ? 1 : -1;
		const tint = random.next();
		if (ground.profile.nearBoardwalk(along) || ground.profile.nearJump(along))
			continue;

		const half = (length / 2) * flip;
		const startHeight = ground.heightAtTrail(along + Math.sin(turn) * half, offset - Math.cos(turn) * half);
		const endHeight = ground.heightAtTrail(along - Math.sin(turn) * half, offset + Math.cos(turn) * half);
		const middleHeight = ground.heightAtTrail(along, offset);
		const point = ground.trail.pointAt(along, offset, scratch);
		const directionX = Math.cos(point.heading + turn) * flip;
		const directionZ = Math.sin(point.heading + turn) * flip;
		chunk.roots.push({
			x: point.x,
			y: Math.max(middleHeight, (startHeight + endHeight) / 2) - radius * rootBury,
			z: point.z,
			yaw: yawAlong(directionX, directionZ),
			pitch: Math.atan2(endHeight - startHeight, length),
			length,
			radius,
			tint,
		});
	}
}

function treadRock(random: SeededRandom, ground: GroundSurface, along: number, lateral: number, size: number, bury: number): RockInstance {
	const { x, z } = ground.trail.pointAt(along, lateral, scratch);
	const squash = random.range(0.3, 0.55);
	return {
		x,
		y: ground.heightAtTrail(along, lateral) - size * squash * bury,
		z,
		size,
		squash,
		rotation: random.range(0, Math.PI * 2),
		form: random.int(0, rockFormCount - 1),
		tint: random.next(),
	};
}

// Flat-topped rocks worn into the tread here and there, and now and then a rock garden: a short stretch where the
// trail picks its way over a jumble of them.
function placeTreadRocks(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, settings: SingletrackSettings): void {
	const halfWidth = settings.width / 2;
	for (let i = 0; i < settings.treadRocksPerChunk; i++) {
		const along = random.range(chunk.start, chunk.end);
		const lateral = random.range(-halfWidth, halfWidth);
		const size = settings.treadRockSizeMin + (settings.treadRockSizeMax - settings.treadRockSizeMin) * random.next() ** 2;
		if (!ground.profile.nearBoardwalk(along) && !ground.profile.nearJump(along))
			chunk.rocks.push(treadRock(random, ground, along, lateral, size, treadRockBury));
	}

	if (!random.chance(settings.rockGardenChance))
		return;

	const gardenStart = random.range(chunk.start, chunk.end - settings.rockGardenLength);
	const reach = halfWidth + settings.edgeSoftness;
	for (let i = 0; i < settings.rockGardenRocks; i++) {
		const along = gardenStart + random.range(0, settings.rockGardenLength);
		const lateral = random.range(-reach, reach);
		const size = random.range(settings.treadRockSizeMin, settings.treadRockSizeMax * 1.4);
		if (!ground.profile.nearBoardwalk(along) && !ground.profile.nearJump(along))
			chunk.rocks.push(treadRock(random, ground, along, lateral, size, gardenRockBury));
	}
}

// A timber laid between two points, each given in trail coordinates, with its top face at the given heights.
function timberBetween(
	ground: GroundSurface,
	from: { along: number; lateral: number; top: number },
	to: { along: number; lateral: number; top: number },
	height: number,
	width: number,
	tint: number,
): TimberInstance {
	const { x: ax, z: az } = ground.trail.pointAt(from.along, from.lateral, scratch);
	const { x: bx, z: bz } = ground.trail.pointAt(to.along, to.lateral, scratch);
	const horizontal = Math.hypot(bx - ax, bz - az);
	return {
		x: (ax + bx) / 2,
		y: (from.top + to.top) / 2 - height / 2,
		z: (az + bz) / 2,
		yaw: yawAlong(bx - ax, bz - az),
		pitch: Math.atan2(to.top - from.top, horizontal),
		roll: 0,
		length: Math.hypot(horizontal, to.top - from.top),
		height,
		width,
		tint,
	};
}

// A low timber boardwalk across the gully: planks laid across the trail on two stringers, carried by pairs of
// posts that reach down to the gully floor.
function placeBoardwalk(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	span: Boardwalk,
	settings: SingletrackSettings,
): void {
	const length = span.end - span.start;
	const slope = (ground.deckAt(span.end - 0.001, 0) - ground.deckAt(span.start + 0.001, 0)) / length;
	const pitch = plankWidth + plankGap;
	for (let along = span.start + pitch / 2; along < span.end; along += pitch) {
		const sample = ground.trail.sample(along, scratch);
		chunk.timber.push({
			x: sample.x,
			y: ground.deckAt(along, 0) - plankThickness / 2,
			z: sample.z,
			yaw: -sample.heading + random.range(-0.03, 0.03),
			pitch: 0,
			roll: Math.atan(slope),
			length: settings.deckWidth,
			height: plankThickness,
			width: plankWidth,
			tint: random.next(),
		});
	}

	const spans = Math.ceil(length / postSpacing);
	const beamTop = (along: number) => ground.deckAt(clamp(along, span.start + 0.001, span.end - 0.001), 0) - plankThickness;
	for (const side of [-1, 1]) {
		const lateral = side * (settings.deckWidth / 2 - stringerInset);
		for (let index = 0; index <= spans; index++) {
			const along = span.start + (length * index) / spans;
			if (index < spans) {
				const next = span.start + (length * (index + 1)) / spans;
				chunk.timber.push(timberBetween(
					ground,
					{ along, lateral, top: beamTop(along) },
					{ along: next, lateral, top: beamTop(next) },
					stringerDepth,
					stringerWidth,
					random.next(),
				));
			}

			const top = beamTop(along) - stringerDepth;
			const bottom = ground.heightAtTrail(along, lateral) - postBury;
			if (top - bottom < shortestPost)
				continue;

			const post = ground.trail.pointAt(along, lateral, scratch);
			chunk.timber.push({
				x: post.x,
				y: (top + bottom) / 2,
				z: post.z,
				yaw: -post.heading,
				pitch: standing,
				roll: 0,
				length: top - bottom,
				height: postSize,
				width: postSize,
				tint: random.next(),
			});
		}
	}
}

function difficultySymbol(
	difficulty: TrailDifficulty,
	palette: FeatureConfig["palette"],
): { shape: SignShape; spin: number; colour: number } {
	switch (difficulty) {
		case TrailDifficulty.Easy:
			return { shape: SignShape.Disc, spin: 0, colour: hexColour(palette.markerEasy) };
		case TrailDifficulty.Intermediate:
			return { shape: SignShape.Square, spin: 0, colour: hexColour(palette.markerIntermediate) };
		case TrailDifficulty.Difficult:
			return { shape: SignShape.Square, spin: Math.PI / 4, colour: hexColour(palette.markerDifficult) };
	}
}

// Spin for the arrow, in the plate's plane: straight up for a straight trail ahead, leaning or pointing to the side
// the trail turns. A negative spin turns the arrow to the rider's right.
function arrowSpin(turn: number): number {
	const size = Math.abs(turn);
	if (size < gentleTurn)
		return 0;
	return -Math.sign(turn) * (size < sharpTurn ? Math.PI / 4 : Math.PI / 2);
}

// A waymarker beside the tread: a timber post with a plate facing riders as they approach, showing the trail's
// difficulty grade and an arrow for the way ahead.
function placeMarker(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, config: FeatureConfig): void {
	const settings = config.singletrack;
	const palette = config.palette;
	const along = random.range(chunk.start, chunk.end);
	const side = random.chance(0.5) ? 1 : -1;
	const tint = random.next();
	if (!random.chance(settings.markerChance) || ground.profile.nearBoardwalk(along))
		return;

	const lateral = side * (settings.width / 2 + settings.edgeSoftness + settings.markerOffset);
	const headingAhead = ground.trail.sample(along + turnLookAhead, scratch).heading;
	const { x: baseX, z: baseZ, heading } = ground.trail.pointAt(along, lateral, scratch);
	const turn = headingAhead - heading;
	const backX = -Math.sin(heading);
	const backZ = Math.cos(heading);
	const groundHeight = ground.heightAtTrail(along, lateral);
	const top = groundHeight + settings.markerHeight;
	const bottom = groundHeight - markerPostBury;
	chunk.markerPosts.push({
		x: baseX,
		y: (top + bottom) / 2,
		z: baseZ,
		yaw: -heading,
		pitch: standing,
		roll: 0,
		length: top - bottom,
		height: markerPostSize,
		width: markerPostSize,
		tint,
	});

	const piece = (
		out: number,
		rise: number,
		shape: SignShape,
		spin: number,
		width: number,
		height: number,
		depth: number,
		colour: number,
	): SignInstance => ({
		x: baseX + backX * out,
		y: top - plateDrop - plateHeight / 2 + rise,
		z: baseZ + backZ * out,
		yaw: -heading,
		spin,
		width,
		height,
		depth,
		shape,
		colour,
	});
	const face = markerPostSize / 2 + plateDepth + pieceGap;
	const symbol = difficultySymbol(ground.profile.difficultyAt(along), palette);
	const plateOut = markerPostSize / 2 + plateDepth / 2;
	chunk.signs.push(piece(plateOut, 0, SignShape.Plate, 0, plateWidth, plateHeight, plateDepth, hexColour(palette.markerPlate)));
	chunk.signs.push(piece(face, symbolRise, symbol.shape, symbol.spin, symbolSize, symbolSize, 1, symbol.colour));
	chunk.signs.push(piece(face, -arrowDrop, SignShape.Arrow, arrowSpin(turn), arrowSize, arrowSize, 1, hexColour(palette.markerArrow)));
}

// Everything built into or across the singletrack within one chunk.
export function placeTrailFeatures(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, config: FeatureConfig): void {
	const settings = config.singletrack;
	placeRoots(random.fork("roots"), ground, chunk, settings);
	placeTreadRocks(random.fork("treadRocks"), ground, chunk, settings);
	const boardwalkRandom = random.fork("boardwalk");
	for (const span of ground.profile.boardwalksCentredIn(chunk.start, chunk.end))
		placeBoardwalk(boardwalkRandom, ground, chunk, span, settings);
	placeMarker(random.fork("marker"), ground, chunk, config);
}
