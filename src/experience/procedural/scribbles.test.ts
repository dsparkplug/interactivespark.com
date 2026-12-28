import { describe, expect, it } from "vitest";
import { slowTestTimeout } from "../../test/timeouts";
import { type ScribblePoint, ScribbleStage } from "../types/Scribbles";
import { createScribble, createScribbleGroup, regularTurns, scribblePatch } from "./scribbles";
import { SeededRandom } from "./seededRandom";

const widths = { early: 0.6, doubled: 2 };
const seeds = Array.from({ length: 40 }, (_, seed) => seed);
const tracks = seeds.map((seed) => createScribble(new SeededRandom(seed), widths));

function stage(track: readonly ScribblePoint[], name: ScribbleStage): ScribblePoint[] {
	return track.filter((point) => point.stage === name);
}

function span(points: readonly ScribblePoint[]): number {
	const across = points.map(({ x }) => x);
	return Math.max(...across) - Math.min(...across);
}

function widest(points: readonly ScribblePoint[]): number {
	return Math.max(...points.map(({ halfWidth }) => halfWidth * 2));
}

function narrowest(points: readonly ScribblePoint[]): number {
	return Math.min(...points.map(({ halfWidth }) => halfWidth * 2));
}

// How many times a line changes direction across the trunk, ignoring changes of less than the given distance.
function turnsAcross(points: readonly ScribblePoint[], ignored: number): number {
	let turns = 0;
	let direction = 0;
	let furthest = points[0]?.x ?? 0;
	for (const { x } of points) {
		if (direction === 0 && Math.abs(x - furthest) > ignored)
			direction = Math.sign(x - furthest);
		if (direction === 0)
			continue;

		if ((x - furthest) * direction > 0) {
			furthest = x;
		} else if ((furthest - x) * direction > ignored) {
			turns++;
			direction = -direction;
			furthest = x;
		}
	}
	return turns;
}

function segmentsCross(a: ScribblePoint, b: ScribblePoint, c: ScribblePoint, d: ScribblePoint): boolean {
	const side = (p: ScribblePoint, q: ScribblePoint, r: ScribblePoint): number =>
		(q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
	return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function crossesItself(points: readonly ScribblePoint[]): boolean {
	for (let i = 1; i < points.length; i++) {
		for (let j = i + 2; j < points.length; j++) {
			const [a, b, c, d] = [points[i - 1], points[i], points[j - 1], points[j]];
			if (a && b && c && d && segmentsCross(a, b, c, d))
				return true;
		}
	}
	return false;
}

describe("createScribble", () => {
	it("bores every part of the track in the order a larva does", () => {
		for (const track of tracks) {
			const order = track.map((point) => point.stage).filter((name, i, all) => name !== all[i - 1]);

			expect(order).toEqual(Object.values(ScribbleStage));
		}
	});

	it("is one line without gaps", () => {
		for (const track of tracks) {
			const gaps = track.slice(1).map((point, i) => Math.hypot(point.x - (track[i]?.x ?? 0), point.y - (track[i]?.y ?? 0)));

			expect(Math.max(...gaps)).toBeLessThan(1.2);
		}
	});

	it("makes its longest swing before a regular zigzag that stays within it", () => {
		for (const track of tracks) {
			const loop = stage(track, ScribbleStage.LongLoop);
			const zigzag = stage(track, ScribbleStage.Zigzag);
			const left = Math.min(...loop.map(({ x }) => x));
			const right = Math.max(...loop.map(({ x }) => x));

			expect(span(loop)).toBeGreaterThan(span(stage(track, ScribbleStage.Early)));
			expect(span(loop)).toBeGreaterThan(span(zigzag));
			for (const { x } of zigzag) {
				// Its small bends can take it a millimetre or so further.
				expect(x).toBeGreaterThan(left - 1.5);
				expect(x).toBeLessThan(right + 1.5);
			}
		}
	});

	it("has the paper's number of turns in its regular zigzag, and they are uneven", () => {
		for (const track of tracks) {
			const zigzag = stage(track, ScribbleStage.Zigzag);
			const heights = zigzag.map(({ y }) => y);

			// The last turn can be close to where the zigzag ends.
			expect(turnsAcross(zigzag, 6)).toBeGreaterThanOrEqual(regularTurns - 1);
			expect(turnsAcross(zigzag, 6)).toBeLessThanOrEqual(regularTurns);
			expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(45);
		}
	});

	it("widens in the second half of its early track, and doubles its zigzag's width on the way back", () => {
		for (const track of tracks) {
			const early = [...stage(track, ScribbleStage.Early), ...stage(track, ScribbleStage.LongLoop)];
			const zigzag = stage(track, ScribbleStage.Zigzag).slice(20);
			const back = stage(track, ScribbleStage.Return);

			expect(narrowest(early.slice(-20))).toBeGreaterThan(widest(early.slice(0, 20)));
			expect(narrowest(zigzag)).toBeGreaterThanOrEqual(widths.doubled / 2);
			expect(narrowest(back)).toBeGreaterThanOrEqual(widths.doubled);
			expect(widest(back)).toBeLessThan(widths.doubled * 1.2);
		}
	});

	it("goes back along the same line, so there is no gap down the middle of the doubled part", () => {
		for (const track of tracks) {
			const zigzag = stage(track, ScribbleStage.Zigzag);
			const places = new Set(zigzag.map(({ x, y }) => `${x},${y}`));

			for (const { x, y } of stage(track, ScribbleStage.Return))
				expect(places.has(`${x},${y}`)).toBe(true);
		}
	});

	it("turns round in a small loop at each end of the doubled part", () => {
		for (const track of tracks) {
			const zigzag = stage(track, ScribbleStage.Zigzag);
			const end = zigzag.at(-1);
			const loop = stage(track, ScribbleStage.FirstTurn);
			const reach = Math.max(...loop.map(({ x, y }) => Math.hypot(x - (end?.x ?? 0), y - (end?.y ?? 0))));
			const second = stage(track, ScribbleStage.SecondTurn);

			expect(reach).toBeGreaterThan(7);
			expect(reach).toBeLessThan(13);
			expect(second.length).toBeGreaterThan(20);
		}
	});

	it("turns the second time both short of the start of the zigzag and past it", () => {
		const reachesStart = tracks.map((track) => {
			const start = stage(track, ScribbleStage.Zigzag)[0];
			const end = stage(track, ScribbleStage.Return).at(-1);
			return start?.x === end?.x && start?.y === end?.y;
		});

		expect(reachesStart).toContain(true);
		expect(reachesStart).toContain(false);
	});

	it("never crosses its own zigzag, or its early track with itself", () => {
		for (const track of tracks.slice(0, 12)) {
			expect(crossesItself(stage(track, ScribbleStage.Zigzag))).toBe(false);
			expect(crossesItself([...stage(track, ScribbleStage.Early), ...stage(track, ScribbleStage.LongLoop)])).toBe(false);
		}
	}, slowTestTimeout);

	it("depends only on its seed", () => {
		const again = createScribble(new SeededRandom(3), widths);

		expect(again).toEqual(tracks[3]);
		expect(tracks[4]).not.toEqual(tracks[3]);
	});
});

describe("createScribbleGroup", () => {
	it.each([
		["the usual widths", widths],
		["the widest the settings allow", { early: 1.5, doubled: 3 }],
	])("keeps every track inside its patch of bark with %s", (_name, trackWidths) => {
		for (let seed = 0; seed < 150; seed++) {
			const points = createScribbleGroup(new SeededRandom(seed), 2, trackWidths).flat();

			for (const { x, y, halfWidth } of points) {
				const edge = Math.min(x, y, scribblePatch - x, scribblePatch - y) - halfWidth;
				// A plain comparison, because an assertion for each of so many points is slow.
				if (edge < 3.9)
					expect(edge).toBeGreaterThanOrEqual(3.9);
			}
		}
	}, slowTestTimeout);

	it("makes as many different tracks as it is asked for", () => {
		const group = createScribbleGroup(new SeededRandom(5), 3, widths);

		expect(group).toHaveLength(3);
		expect(new Set(group.map((track) => track.length)).size).toBe(3);
	});
});
