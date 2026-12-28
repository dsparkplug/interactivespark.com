import { clamp } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { type ScribblePoint, ScribbleStage, type ScribbleWidths } from "../types/Scribbles";
import type { SeededRandom } from "./seededRandom";

// Every length is in millimetres at life size. x runs across the trunk and y along it.
interface Point {
	x: number;
	y: number;
}

interface Corner extends Point {
	radius: number;
}

interface CoursePoint extends Point {
	// How many corners it is past the middle of.
	turns: number;
}

// A point of a line, with the direction the line runs in there.
interface LinePoint extends Point {
	tangentX: number;
	tangentY: number;
}

// The side of the square patch of bark that a group of tracks is drawn in, and the empty edge inside it.
export const scribblePatch = 180;
const patchMargin = 4;
const placesTried = 12;

const step = 0.5;
export const regularTurns = 6;
const earlyTurns = { min: 2, max: 3 };
const earlySpan = { min: 45, max: 75 };
const earlyAdvance = { min: 5, max: 8 };
const longLoopSpan = { min: 100, max: 125 };
const longLoopAdvance = { min: 8, max: 12 };
const zigzagSpan = { min: 38, max: 61 };
const zigzagLength = { min: 63, max: 104 };
// The early track is this share of its usual width in its first half, and as much wider in its second.
const earlyFirstHalf = 0.85;
// How far a new width takes to be reached.
const widenOver = 6;
// A track is up to this much wider in places, so its edges are a little rough.
const roughness = 0.15;
const roughnessLength = 2.5;

// A smooth random value from -1 to 1 along a line, with a new value at every multiple of the length.
function wander(random: SeededRandom, length: number): (along: number) => number {
	const values: number[] = [];
	return (along) => {
		const position = along / length;
		const index = Math.floor(position);
		while (values.length < index + 2)
			values.push(random.range(-1, 1));
		const from = values[index] ?? 0;
		return from + ((values[index + 1] ?? 0) - from) * smoothstep(0, 1, position - index);
	};
}

function distance(a: Point, b: Point): number {
	return Math.hypot(b.x - a.x, b.y - a.y);
}

function addLine(points: CoursePoint[], to: Point, turns: number): void {
	const from = points.at(-1);
	if (!from) {
		points.push({ x: to.x, y: to.y, turns });
		return;
	}

	const count = Math.max(1, Math.ceil(distance(from, to) / step));
	for (let i = 1; i <= count; i++)
		points.push({ x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count, turns });
}

// Joins corners with straight lines and rounds each corner off with an arc.
function roundedLine(corners: readonly Corner[]): CoursePoint[] {
	const points: CoursePoint[] = [];
	corners.forEach((corner, index) => {
		const before = corners[index - 1];
		const after = corners[index + 1];
		if (!before || !after) {
			addLine(points, corner, Math.max(0, index - 1));
			return;
		}

		const inLength = distance(before, corner);
		const outLength = distance(corner, after);
		const inX = (before.x - corner.x) / inLength;
		const inY = (before.y - corner.y) / inLength;
		const outX = (after.x - corner.x) / outLength;
		const outY = (after.y - corner.y) / outLength;
		const half = Math.acos(clamp(inX * outX + inY * outY, -1, 1)) / 2;
		const cut = Math.min(corner.radius / Math.tan(half), inLength * 0.48, outLength * 0.48);
		const radius = cut * Math.tan(half);
		const start = { x: corner.x + inX * cut, y: corner.y + inY * cut };
		addLine(points, start, index - 1);

		const bisector = Math.hypot(inX + outX, inY + outY);
		const toCentre = radius / Math.sin(half);
		const centreX = corner.x + ((inX + outX) / bisector) * toCentre;
		const centreY = corner.y + ((inY + outY) / bisector) * toCentre;
		const angle = Math.atan2(start.y - centreY, start.x - centreX);
		const sweep = (Math.PI - half * 2) * -Math.sign(inX * outY - inY * outX);
		const count = Math.max(2, Math.ceil((Math.abs(sweep) * radius) / step));
		for (let i = 1; i <= count; i++) {
			const turned = angle + (sweep * i) / count;
			points.push({
				x: centreX + Math.cos(turned) * radius,
				y: centreY + Math.sin(turned) * radius,
				turns: i * 2 > count ? index : index - 1,
			});
		}
	});
	return points;
}

function withTangents(points: readonly Point[]): LinePoint[] {
	return points.map((point, index) => {
		const before = points[Math.max(0, index - 1)] ?? point;
		const after = points[Math.min(points.length - 1, index + 1)] ?? point;
		const reach = distance(before, after) || 1;
		return { x: point.x, y: point.y, tangentX: (after.x - before.x) / reach, tangentY: (after.y - before.y) / reach };
	});
}

// The point at a distance to one side of a line.
function beside(point: LinePoint, aside: number): Point {
	return { x: point.x - point.tangentY * aside, y: point.y + point.tangentX * aside };
}

// Moves each point a little to one side or the other, so that nothing on the line is straight.
function withWander(points: readonly CoursePoint[], random: SeededRandom, amount: number, length: number): CoursePoint[] {
	const offset = wander(random, length);
	const line = withTangents(points);
	return points.map((point, index) => {
		const at = line[index];
		return at ? { ...beside(at, offset(index * step) * amount), turns: point.turns } : point;
	});
}

// A smooth curve through points (Catmull-Rom). The first and last only set its direction at its ends.
function smoothCurve(through: readonly Point[]): Point[] {
	const points: Point[] = [];
	for (let i = 1; i < through.length - 2; i++) {
		const [a, b, c, d] = through.slice(i - 1, i + 3);
		if (!a || !b || !c || !d)
			continue;

		const at = (t: number, p: number, q: number, r: number, s: number): number =>
			0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t ** 2 + (3 * q - p - 3 * r + s) * t ** 3);
		const count = Math.max(2, Math.ceil(distance(b, c) / (step * 0.6)));
		for (let j = i === 1 ? 0 : 1; j <= count; j++)
			points.push({ x: at(j / count, a.x, b.x, c.x, d.x), y: at(j / count, a.y, b.y, c.y, d.y) });
	}
	return points;
}

// The small loop a larva turns round in, shaped like a drop, which leaves the end of a line and comes back to it.
function turningLoop(random: SeededRandom, end: Point, headingX: number, headingY: number): Point[] {
	const length = random.range(7.5, 11);
	const width = random.range(2.5, 3.4) * (random.chance(0.5) ? 1 : -1);
	const lean = random.range(-1.2, 1.2);
	const count = Math.ceil((length * 3) / step);
	return Array.from({ length: count + 1 }, (_, i) => {
		const t = i / count;
		const out = Math.sin(Math.PI * t);
		const along = length * out;
		const aside = width * Math.sin(Math.PI * 2 * t) * out + lean * out * out;
		return { x: end.x + headingX * along - headingY * aside, y: end.y + headingY * along + headingX * aside };
	});
}

interface Course {
	corners: Corner[];
	// The corners that the long loop's swing and its way back to the zigzag come after, counted from 0.
	longLoopAfter: number;
	zigzagAfter: number;
	// How far across the trunk the zigzag begins.
	zigzagEdge: number;
}

// The corners of the larva's way to its first turning loop. It swings from side to side and only ever moves one way
// along the trunk, so this line never crosses itself.
function planCourse(random: SeededRandom): Course {
	const corners: Corner[] = [];
	let y = 0;
	let side = random.chance(0.5) ? 1 : -1;
	const turn = (x: number, advance: number, radius: number): void => {
		corners.push({ x, y, radius });
		y += advance;
		side = -side;
	};
	const earlyStep = (): number => random.range(earlyAdvance.min, earlyAdvance.max);
	const loopStep = (): number => random.range(longLoopAdvance.min, longLoopAdvance.max);

	turn(side * random.range(5, 20), earlyStep(), 1);
	const turns = random.int(earlyTurns.min, earlyTurns.max);
	for (let i = 0; i < turns; i++)
		turn((side * random.range(earlySpan.min, earlySpan.max)) / 2, earlyStep(), random.range(1, 2));
	const loopSpan = random.range(longLoopSpan.min, longLoopSpan.max);
	const longLoopAfter = corners.length;
	turn((side * loopSpan) / 2, loopStep(), random.range(1.2, 2));
	const zigzagAfter = corners.length;
	turn((side * loopSpan) / 2, loopStep(), random.range(1.2, 2));

	const span = random.range(zigzagSpan.min, zigzagSpan.max);
	const length = random.range(zigzagLength.min, zigzagLength.max);
	const uneven = Array.from({ length: regularTurns }, () => random.range(0.55, 1.45));
	const total = uneven.reduce((sum, share) => sum + share, 0);
	const centre = random.range(-0.25, 0.25) * (loopSpan - span);
	const zigzagEdge = centre - (side * span) / 2;
	for (const share of uneven)
		turn(centre + ((side * span) / 2) * random.range(0.62, 1), (length * share) / total, random.range(1.7, 3));
	corners.push({ x: centre + ((side * span) / 2) * random.range(0, 0.6), y, radius: 1 });
	return { corners, longLoopAfter, zigzagAfter, zigzagEdge };
}

interface WayBack {
	// Where the larva leaves the zigzag on its way back, counted from its start.
	leaves: number;
	// How far it goes on past the start of the zigzag, and its second turning loop.
	past: Point[];
	turn: Point[];
	// Its way back from there over the part past the start, which doubles its width too.
	doubled: Point[];
}

// A second turning loop short of the start of the zigzag, beside its first swing and on its outer side, where there
// is room.
function turnShort(random: SeededRandom, line: readonly LinePoint[]): WayBack {
	const leaves = Math.round(random.range(10, 16) / step);
	const at = line[leaves];
	const end = line[leaves + Math.round(random.range(8, 11) / step)];
	if (!at || !end)
		throw new RangeError("A scribble's zigzag is too short for its second turning loop.");

	const gap = random.range(4, 5) * (at.tangentX > 0 ? -1 : 1);
	const point = (along: number, aside: number): Point => ({
		x: at.x + at.tangentX * along - at.tangentY * aside,
		y: at.y + at.tangentY * along + at.tangentX * aside,
	});
	const turn = smoothCurve([
		point(2, 0),
		at,
		point(-3.5, gap * 0.4),
		point(-2.5, gap),
		point(3, gap * 0.85),
		end,
		{ x: end.x + at.tangentX * 2, y: end.y + at.tangentY * 2 },
	]);
	return { leaves, past: [], turn, doubled: [] };
}

// A second turning loop past the start of the zigzag. The larva bears off across its early track on the way.
function turnPast(random: SeededRandom, start: LinePoint): WayBack {
	const length = random.range(14, 20);
	const bend = random.range(0.8, 1.2) * length;
	const count = Math.ceil((length + bend) / step);
	const past = Array.from({ length: count + 1 }, (_, i) => {
		const t = i / count;
		return { x: start.x - start.tangentX * length * t, y: start.y - start.tangentY * length * t - bend * t * t };
	});
	const end = withTangents(past).at(-1) ?? start;
	return { leaves: 0, past, turn: turningLoop(random, end, end.tangentX, end.tangentY), doubled: past.toReversed() };
}

// One larva's whole track, in the order it was bored, starting near (0, 0) and going down.
export function createScribble(random: SeededRandom, widths: ScribbleWidths): ScribblePoint[] {
	const { corners, longLoopAfter, zigzagAfter, zigzagEdge } = planCourse(random);
	const course = withWander(withWander(roundedLine(corners), random, 0.9, 12), random, 0.22, 3.5);
	const longLoopStart = course.findIndex(({ turns }) => turns === longLoopAfter);
	const turnedBack = course.findIndex(({ turns }) => turns === zigzagAfter);
	const inwards = Math.sign(zigzagEdge - (corners[zigzagAfter]?.x ?? 0));
	const zigzagStart = course.findIndex(({ x }, index) => index >= turnedBack && (x - zigzagEdge) * inwards >= 0);
	const line = withTangents(course.slice(zigzagStart));
	const first = line[0];
	const last = line.at(-1);
	if (!first || !last)
		throw new RangeError("A scribble needs a zigzag.");

	const single = widths.doubled / 2;
	const settle = (index: number): number => smoothstep(0, widenOver, index * step);
	const { leaves, past, turn, doubled } = random.chance(0.5) ? turnShort(random, line) : turnPast(random, first);
	const firstTurn = turningLoop(random, last, last.tangentX, last.tangentY);

	const track: ScribblePoint[] = [];
	const rough = wander(random, roughnessLength);
	const add = (points: readonly Point[], stage: ScribbleStage, halfWidth: (index: number) => number): void => {
		points.forEach(({ x, y }, index) => {
			const wider = 1 + (roughness * (1 + rough(track.length * step))) / 2;
			track.push({ x, y, halfWidth: halfWidth(index) * wider, stage });
		});
	};
	const halfway = zigzagStart / 2;
	const early = (index: number): number => {
		const wider = smoothstep(halfway - widenOver / step, halfway + widenOver / step, index);
		return (widths.early / 2) * (earlyFirstHalf + (1 - earlyFirstHalf) * 2 * wider);
	};
	const beforeZigzag = early(zigzagStart);
	const bored = (): number => single / 2;
	const enlarged = (): number => widths.doubled / 2;
	add(course.slice(0, longLoopStart), ScribbleStage.Early, early);
	add(course.slice(longLoopStart, zigzagStart), ScribbleStage.LongLoop, (index) => early(longLoopStart + index));
	add(line, ScribbleStage.Zigzag, (index) => beforeZigzag + (single / 2 - beforeZigzag) * settle(index));
	add(firstTurn.slice(1, -1), ScribbleStage.FirstTurn, bored);
	add(line.slice(leaves).reverse(), ScribbleStage.Return, enlarged);
	add(past.slice(1), ScribbleStage.SecondTurn, bored);
	add(turn.slice(1), ScribbleStage.SecondTurn, bored);
	add(doubled.slice(1), ScribbleStage.SecondTurn, enlarged);
	return track;
}

interface Bounds {
	left: number;
	right: number;
	low: number;
	high: number;
}

function boundsOf(points: readonly ScribblePoint[]): Bounds {
	const bounds: Bounds = { left: Infinity, right: -Infinity, low: Infinity, high: -Infinity };
	for (const { x, y, halfWidth } of points) {
		bounds.left = Math.min(bounds.left, x - halfWidth);
		bounds.right = Math.max(bounds.right, x + halfWidth);
		bounds.low = Math.min(bounds.low, y - halfWidth);
		bounds.high = Math.max(bounds.high, y + halfWidth);
	}
	return bounds;
}

// The middle of a track's wide part, across the trunk.
function zigzagMiddle(track: readonly ScribblePoint[]): number {
	const { left, right } = boundsOf(track.filter(({ stage }) => stage === ScribbleStage.Return));
	return (left + right) / 2;
}

// Puts a track somewhere in its patch. The wide parts of a group's tracks are kept apart where there is room, as they
// mostly are on real bark.
function placeInPatch(random: SeededRandom, track: readonly ScribblePoint[], middles: readonly number[]): ScribblePoint[] {
	const { left, right, low, high } = boundsOf(track);
	const spareX = scribblePatch - patchMargin * 2 - (right - left);
	const spareY = scribblePatch - patchMargin * 2 - (high - low);
	if (spareX < 0 || spareY < 0)
		throw new RangeError("A scribble does not fit in its patch of bark.");

	const middle = zigzagMiddle(track);
	let moveX = 0;
	let furthest = -1;
	for (let i = 0; i < placesTried; i++) {
		const move = patchMargin + spareX * random.next() - left;
		const apart = Math.min(...middles.map((other) => Math.abs(middle + move - other)));
		if (apart > furthest) {
			furthest = apart;
			moveX = move;
		}
	}
	const moveY = patchMargin + spareY * random.next() - low;
	return track.map((point) => ({ ...point, x: point.x + moveX, y: point.y + moveY }));
}

// One or more tracks in a square patch of bark, from (0, 0) to its size. Different tracks may cross.
export function createScribbleGroup(random: SeededRandom, count: number, widths: ScribbleWidths): ScribblePoint[][] {
	const group: ScribblePoint[][] = [];
	for (let i = 0; i < count; i++) {
		const mirrorX = random.chance(0.5) ? -1 : 1;
		const mirrorY = random.chance(0.5) ? -1 : 1;
		const track = createScribble(random, widths).map((point) => ({ ...point, x: point.x * mirrorX, y: point.y * mirrorY }));
		group.push(placeInPatch(random, track, group.map(zigzagMiddle)));
	}
	return group;
}
