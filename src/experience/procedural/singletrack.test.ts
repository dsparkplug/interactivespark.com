import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { generateBareChunk } from "../../test/forestChunks";
import { testGround, testTrail } from "../../test/ground";
import { slowTestTimeout } from "../../test/timeouts";
import type { ForestChunk } from "../types/ForestChunk";
import { JumpKind } from "../types/JumpKind";
import { SignShape } from "../types/SignShape";
import { TrailDifficulty } from "../types/TrailDifficulty";
import type { GroundSurface } from "./GroundSurface";
import type { TrailLocation, TrailSample } from "./TrailCurve";
import { timberCapacity } from "./trailFeatures";
import { type Boardwalk, createJump, type Jump, type ProfileSection, type SingletrackSettings, TrailProfile } from "./TrailProfile";

const config = defaultConfig;

function profile(seed: number, overrides: Partial<SingletrackSettings> = {}): TrailProfile {
	return new TrailProfile(seed, withConfig({ singletrack: overrides }).singletrack);
}

const rideSample: TrailSample = { x: 0, z: 0, heading: 0 };

// The height the traveller rides at on the centreline, with the ground focused there.
function rideAt(ground: GroundSurface, along: number): number {
	ground.trail.sample(along, rideSample);
	ground.setFocus(along);
	return ground.rideHeightAt(rideSample.x, rideSample.z);
}

function offsetAt(trailProfile: TrailProfile, along: number, lateral: number, curvature: number): number {
	const section: ProfileSection = { bank: 0, roller: 0, dip: 0, gully: 0, jump: 0 };
	return trailProfile.offsetInSection(trailProfile.section(along, curvature, section), lateral);
}

function findBoardwalk(trailProfile: TrailProfile): Boardwalk {
	const span: Boardwalk = { start: 0, end: 0 };
	for (let along = 0; along < 5000; along += 1) {
		if (trailProfile.boardwalkAt(along, span))
			return span;
	}
	throw new Error("Expected a boardwalk within 5 km.");
}

function collectJumps(trailProfile: TrailProfile, length = 6000): Jump[] {
	const jumps: Jump[] = [];
	const jump = createJump();
	for (let along = 0; along < length; along += 0.5) {
		if (trailProfile.jumpAt(along, jump) && jumps.at(-1)?.start !== jump.start)
			jumps.push({ ...jump });
	}
	return jumps;
}

function findJump(trailProfile: TrailProfile, kind: JumpKind): Jump {
	const jump = collectJumps(trailProfile).find((candidate) => candidate.kind === kind);
	if (!jump)
		throw new Error("Expected a " + kind + " jump within 6 km.");
	return jump;
}

describe("TrailCurve.locate", () => {
	it("reports a point to the right of the trail as positive lateral and to the left as negative", () => {
		const trail = testTrail(4);
		const sample: TrailSample = { x: 0, z: 0, heading: 0 };
		const location: TrailLocation = { along: 0, lateral: 0 };
		trail.sample(37.3, sample);
		const rightX = Math.cos(sample.heading);
		const rightZ = Math.sin(sample.heading);

		trail.locate(sample.x + rightX * 0.6, sample.z + rightZ * 0.6, 0, 80, location);
		const right = { ...location };
		trail.locate(sample.x - rightX * 0.4, sample.z - rightZ * 0.4, 0, 80, location);

		expect(right.along).toBeCloseTo(37.3, 1);
		expect(right.lateral).toBeCloseTo(0.6, 2);
		expect(location.along).toBeCloseTo(37.3, 1);
		expect(location.lateral).toBeCloseTo(-0.4, 2);
	});
});

describe("TrailCurve.curvatureAt", () => {
	it("is positive where the heading is increasing, which is a right-hand turn", () => {
		const trail = testTrail(9);
		const before: TrailSample = { x: 0, z: 0, heading: 0 };
		const after: TrailSample = { x: 0, z: 0, heading: 0 };
		for (let along = 10; along < 200; along += 7) {
			trail.sample(along - 1, before);
			trail.sample(along + 1, after);
			expect(Math.sign(trail.curvatureAt(along))).toBe(Math.sign(after.heading - before.heading));
		}
	});
});

describe("TrailProfile", () => {
	it("masks the tread fully at the centre and not at all beyond its soft edge", () => {
		const trailProfile = profile(1);
		const { width, edgeSoftness } = config.singletrack;

		expect(trailProfile.treadMask(0)).toBe(1);
		expect(trailProfile.treadMask(width / 2 + edgeSoftness + 0.01)).toBe(0);
		expect(trailProfile.treadMask(-(width / 2 + edgeSoftness + 0.01))).toBe(0);
	});

	it("raises the outside edge of a right-hand turn above the inside edge", () => {
		const trailProfile = profile(1, { rollerAmplitude: 0, dipDepth: 0, bridgeChance: 0 });
		const edge = config.singletrack.width / 2;

		const outside = offsetAt(trailProfile, 20, -edge, 0.1);
		const inside = offsetAt(trailProfile, 20, edge, 0.1);

		expect(outside).toBeGreaterThan(inside);
		expect(trailProfile.bank(20, 0.1)).toBeGreaterThan(0);
		expect(trailProfile.bank(20, -0.1)).toBeLessThan(0);
	});

	it("never banks beyond the maximum", () => {
		const trailProfile = profile(1, { bridgeChance: 0 });

		expect(trailProfile.bank(20, 50)).toBeCloseTo(config.singletrack.maxBank, 6);
	});

	it("gives the same shape for the same seed", () => {
		const a = profile(77);
		const b = profile(77);

		for (let along = 0; along < 400; along += 3.7)
			expect(offsetAt(a, along, 0.2, 0.05)).toBe(offsetAt(b, along, 0.2, 0.05));
	});

	it("does not place a boardwalk in the first stretch of trail", () => {
		const trailProfile = profile(3, { bridgeChance: 1 });
		const span: Boardwalk = { start: 0, end: 0 };

		for (let along = 0; along < config.singletrack.bridgeSpacing; along += 0.5)
			expect(trailProfile.boardwalkAt(along, span)).toBe(false);
	});

	it("sinks a gully under the middle of each boardwalk", () => {
		const trailProfile = profile(5, { bridgeChance: 1 });
		const span = findBoardwalk(trailProfile);
		const middle = (span.start + span.end) / 2;

		expect(offsetAt(trailProfile, middle, 0, 0)).toBeLessThan(-config.singletrack.gullyDepth * 0.9);
	});
});

describe("TrailProfile jumps", () => {
	const smooth = { jumpChance: 1, rollerAmplitude: 0, dipDepth: 0, bridgeChance: 0 };

	it("puts no jumps on easy sections and gaps only on difficult ones", () => {
		const trailProfile = profile(11, { jumpChance: 1 });

		const jumps = collectJumps(trailProfile);

		expect(jumps.some((jump) => jump.kind === JumpKind.Gap)).toBe(true);
		for (const jump of jumps) {
			expect(trailProfile.difficultyAt(jump.start)).not.toBe(TrailDifficulty.Easy);
			expect(trailProfile.difficultyAt(jump.end)).toBe(trailProfile.difficultyAt(jump.start));
			if (jump.kind === JumpKind.Gap)
				expect(trailProfile.difficultyAt(jump.start)).toBe(TrailDifficulty.Difficult);
		}
	});

	it("keeps every part of a jump on its line's grade when grade sections are shorter than the jump spacing", () => {
		const trailProfile = profile(11, { jumpChance: 1, jumpSpacing: 200, markerSectionLength: 50 });
		const jump = createJump();
		let onJumps = 0;
		let offGrade = 0;

		for (let along = 0; along < 6000; along += 0.5) {
			if (!trailProfile.jumpAt(along, jump))
				continue;

			onJumps++;
			const grade = trailProfile.difficultyAt(along);
			const lineGrade = jump.kind === JumpKind.Gap ? TrailDifficulty.Difficult : trailProfile.difficultyAt(jump.start);
			if (grade === TrailDifficulty.Easy || grade !== lineGrade)
				offGrade++;
		}

		expect(onJumps).toBeGreaterThan(0);
		expect(offGrade).toBe(0);
	});

	it("keeps every jump clear of boardwalks", () => {
		const trailProfile = profile(12, { jumpChance: 1, bridgeChance: 1 });
		const span: Boardwalk = { start: 0, end: 0 };

		const jumps = collectJumps(trailProfile);

		expect(jumps.length).toBeGreaterThan(0);
		for (const jump of jumps) {
			for (let along = jump.start - 2.5; along <= jump.end + 2.5; along += 0.5)
				expect(trailProfile.boardwalkAt(along, span)).toBe(false);
		}
	});

	it("raises a table top's deck to the jump height above the trail before it", () => {
		const trailProfile = profile(13, smooth);
		const jump = findJump(trailProfile, JumpKind.TableTop);

		const rise = offsetAt(trailProfile, (jump.lip + jump.knuckle) / 2, 0, 0) - offsetAt(trailProfile, jump.start - 1, 0, 0);

		expect(rise).toBeCloseTo(jump.height, 3);
	});

	it("digs a gap's floor below the trail between the lip and the landing", () => {
		const trailProfile = profile(14, smooth);
		const jump = findJump(trailProfile, JumpKind.Gap);

		const drop = offsetAt(trailProfile, (jump.lip + jump.knuckle) / 2, 0, 0) - offsetAt(trailProfile, jump.start - 1, 0, 0);

		expect(drop).toBeCloseTo(-config.singletrack.gapDepth, 3);
	});

	it("reports the touchdown of the jump just landed as the landing behind", () => {
		const trailProfile = profile(15, smooth);
		const jump = findJump(trailProfile, JumpKind.TableTop);

		expect(trailProfile.landingBehind(jump.end + 1, config.travel.reverseLimit)).toBeCloseTo(jump.touchdown, 6);
		expect(trailProfile.landingBehind(jump.lip, 1)).toBe(Number.NEGATIVE_INFINITY);
	});
});

describe("GroundSurface", () => {
	it("flies an arc from the lip of a gap that stays above the ground and lands at touchdown", () => {
		const ground = testGround(16, config, profile(16, { jumpChance: 1, bridgeChance: 0 }));
		const jump = findJump(ground.profile, JumpKind.Gap);
		const middle = (jump.lip + jump.knuckle) / 2;

		for (let along = jump.lip; along < jump.touchdown; along += 0.1)
			expect(rideAt(ground, along)).toBeGreaterThanOrEqual(ground.heightAtTrail(along, 0) - 1e-6);

		expect(rideAt(ground, jump.lip)).toBeCloseTo(ground.heightAtTrail(jump.lip, 0), 3);
		expect(rideAt(ground, jump.touchdown - 0.01)).toBeCloseTo(ground.heightAtTrail(jump.touchdown, 0), 1);
		expect(rideAt(ground, middle) - ground.heightAtTrail(middle, 0)).toBeGreaterThan(jump.height);
		expect(ground.airborneAt(middle)).toBe(true);
		expect(ground.airborneAt(jump.lip - 0.1)).toBe(false);
	});

	it("bridges a gap from the lip to the knuckle for the spark, and leaves table tops as they are", () => {
		const ground = testGround(18, config, profile(18, { jumpChance: 1, bridgeChance: 0 }));
		const gap = findJump(ground.profile, JumpKind.Gap);
		const table = findJump(ground.profile, JumpKind.TableTop);
		const bridgedAt = (along: number): number => {
			const sample = ground.trail.sample(along, { x: 0, z: 0, heading: 0 });
			ground.setFocus(along);
			return ground.bridged.heightAt(sample.x, sample.z) - ground.heightAt(sample.x, sample.z);
		};
		const middle = (gap.lip + gap.knuckle) / 2;
		const bridge = (ground.heightAtTrail(gap.lip, 0) + ground.heightAtTrail(gap.knuckle, 0)) / 2;

		expect(bridgedAt(middle) + ground.heightAtTrail(middle, 0)).toBeCloseTo(bridge, 2);
		expect(bridgedAt(middle)).toBeGreaterThan(gap.height);
		expect(bridgedAt((table.lip + table.knuckle) / 2)).toBeCloseTo(0, 6);
		expect(bridgedAt(gap.touchdown)).toBeCloseTo(0, 6);
	});

	it("rides through touchdown without a change of slope", () => {
		const ground = testGround(20, config, profile(20, { jumpChance: 1, bridgeChance: 0 }));
		const jump = findJump(ground.profile, JumpKind.Gap);

		const arriving = (rideAt(ground, jump.touchdown - 0.02) - rideAt(ground, jump.touchdown - 0.07)) / 0.05;
		const landed = (rideAt(ground, jump.touchdown + 0.07) - rideAt(ground, jump.touchdown + 0.02)) / 0.05;

		expect(landed).toBeCloseTo(arriving, 1);
	});

	it("rides smoothly over a jump well off the centreline, without stepping at the lip or touchdown", () => {
		const ground = testGround(22, config, profile(22, { jumpChance: 1, bridgeChance: 0 }));
		const jump = findJump(ground.profile, JumpKind.Gap);
		const sample: TrailSample = { x: 0, z: 0, heading: 0 };
		const lateral = 1.1;
		const step = 0.05;
		let previous = Number.NaN;
		let largest = 0;

		for (let along = jump.lip - 1; along < jump.touchdown + 1; along += step) {
			ground.trail.sample(along, sample);
			ground.setFocus(along);
			const height = ground.rideHeightAt(
				sample.x + Math.cos(sample.heading) * lateral,
				sample.z + Math.sin(sample.heading) * lateral,
			);
			if (!Number.isNaN(previous))
				largest = Math.max(largest, Math.abs(height - previous));
			previous = height;
		}

		expect(largest).toBeLessThan(0.1);
	});

	it("dips the ride below the ground just after touchdown", () => {
		const ground = testGround(18, config, profile(18, { jumpChance: 1, bridgeChance: 0 }));
		const jump = findJump(ground.profile, JumpKind.Gap);
		const sample = ground.trail.sample(jump.touchdown + 0.5, { x: 0, z: 0, heading: 0 });
		ground.setFocus(jump.touchdown);

		const groundHeight = ground.heightAt(sample.x, sample.z);

		expect(ground.rideHeightAt(sample.x, sample.z)).toBeLessThan(groundHeight);
	});

	it("carries the traveller over a gully on the boardwalk deck", () => {
		const ground = testGround(6, config, profile(6, { bridgeChance: 1 }));
		const span = findBoardwalk(ground.profile);
		const middle = (span.start + span.end) / 2;
		const sample = ground.trail.sample(middle, { x: 0, z: 0, heading: 0 });
		ground.setFocus(middle);

		const standing = ground.heightAt(sample.x, sample.z);
		const gullyFloor = ground.heightAtTrail(middle, 0);

		expect(standing).toBeCloseTo(ground.deckAt(middle, 0), 6);
		expect(standing - gullyFloor).toBeGreaterThan(config.singletrack.gullyDepth * 0.5);
	});

	it("rolls the ride and the spark's floor onto and off a boardwalk without a step", () => {
		const ground = testGround(6, config, profile(6, { bridgeChance: 1 }));
		const span = findBoardwalk(ground.profile);
		const sample: TrailSample = { x: 0, z: 0, heading: 0 };
		const surfaces = [ground.ride, ground.bridged];
		const previous = surfaces.map(() => Number.NaN);
		let largest = 0;

		for (const end of [span.start, span.end]) {
			previous.fill(Number.NaN);
			for (let along = end - 1; along <= end + 1; along += 0.02) {
				ground.trail.sample(along, sample);
				ground.setFocus(along);
				surfaces.forEach((surface, index) => {
					const height = surface.heightAt(sample.x, sample.z);
					if (!Number.isNaN(previous[index]))
						largest = Math.max(largest, Math.abs(height - (previous[index] ?? height)));
					previous[index] = height;
				});
			}
		}

		expect(largest).toBeLessThan(0.02);
	});

	it("rides fully up onto a boardwalk shorter than twice the deck ramp", () => {
		const ground = testGround(6, config, profile(6, { bridgeChance: 1, bridgeLength: 4, deckRamp: 5 }));
		const span = findBoardwalk(ground.profile);
		const middle = (span.start + span.end) / 2;
		const sample = ground.trail.sample(middle, { x: 0, z: 0, heading: 0 });
		ground.setFocus(middle);

		const riding = ground.ride.heightAt(sample.x, sample.z);

		expect(riding).toBeCloseTo(ground.deckAt(middle, 0), 6);
	});

	it("keeps the deck of a boardwalk nearly as long as its cell to its far end", () => {
		const ground = testGround(6, config, profile(6, { bridgeChance: 1, bridgeSpacing: 30, bridgeLength: 28 }));
		const span = findBoardwalk(ground.profile);

		const deck = ground.deckAt(span.end - 0.25, 0);

		expect(Number.isFinite(deck)).toBe(true);
	});

	it("lays every plank of a boardwalk nearly as long as its cell flat and at a finite height", { timeout: slowTestTimeout }, () => {
		const long = withConfig({ singletrack: { bridgeChance: 1, bridgeSpacing: 30, bridgeLength: 28 } });
		const ground = testGround(32, long);
		const planks = Array.from({ length: 30 }, (_, index) => generateBareChunk(index, 5, ground, long)).flatMap((chunk) => chunk.timber);

		expect(planks.length).toBeGreaterThan(0);
		expect(planks.filter((plank) => !Number.isFinite(plank.y) || Math.abs(plank.roll) > 1)).toEqual([]);
	});

	it("still stands a discovery on the full deck height at the ends of a boardwalk", () => {
		const ground = testGround(6, config, profile(6, { bridgeChance: 1 }));
		const span = findBoardwalk(ground.profile);
		const along = span.start + 0.05;
		const sample = ground.trail.sample(along, { x: 0, z: 0, heading: 0 });
		ground.setFocus(along);

		const standing = ground.heightAt(sample.x, sample.z);

		expect(standing).toBeCloseTo(ground.deckAt(along, 0), 6);
	});

	it("agrees with itself whether a point is given in world or trail coordinates", () => {
		const ground = testGround(8, config, profile(8, { bridgeChance: 0 }));
		const sample = ground.trail.sample(55, { x: 0, z: 0, heading: 0 });
		const x = sample.x + Math.cos(sample.heading) * 0.3;
		const z = sample.z + Math.sin(sample.heading) * 0.3;
		ground.setFocus(50);

		expect(ground.heightAt(x, z)).toBeCloseTo(ground.heightAtTrail(55, 0.3), 2);
	});
});

describe("trail features", () => {
	const bridged = withConfig({ singletrack: { bridgeChance: 1, rockGardenChance: 1, markerChance: 0 } });

	it("builds each boardwalk in exactly one chunk, within the timber capacity", { timeout: slowTestTimeout }, () => {
		const ground = testGround(31, bridged);
		const chunks = Array.from({ length: 40 }, (_, index) => generateBareChunk(index, 4, ground, bridged));
		const withTimber = chunks.filter((chunk) => chunk.timber.length > 0);
		const boardwalks = new Set<number>();
		const span: Boardwalk = { start: 0, end: 0 };
		for (let along = 0; along < chunks.length * config.chunks.length; along += 1) {
			if (ground.profile.boardwalkAt(along, span))
				boardwalks.add(span.start);
		}

		expect(withTimber.length).toBe(boardwalks.size);
		for (const chunk of withTimber)
			expect(chunk.timber.length).toBeLessThanOrEqual(timberCapacity(bridged.singletrack, bridged.chunks.length));
	});

	it("lays timber on every boardwalk when a chunk holds more than one", () => {
		const crowded = withConfig({ chunks: { length: 100 }, singletrack: { bridgeSpacing: 30, bridgeChance: 1, markerChance: 0 } });
		const ground = testGround(34, crowded);
		const chunk = generateBareChunk(2, 4, ground, crowded);
		const spans = ground.profile.boardwalksCentredIn(chunk.start, chunk.end);
		const plankAt = (along: number) => {
			const centre = ground.trail.sample(along, { x: 0, z: 0, heading: 0 });
			return chunk.timber.some((timber) =>
				timber.length === crowded.singletrack.deckWidth && Math.hypot(timber.x - centre.x, timber.z - centre.z) < 0.2);
		};

		expect(spans.length).toBeGreaterThan(1);
		for (const span of spans)
			expect(plankAt((span.start + span.end) / 2)).toBe(true);
		expect(chunk.timber.length).toBeLessThanOrEqual(timberCapacity(crowded.singletrack, crowded.chunks.length));
	});

	it("lays the planks with their tops at the deck height", () => {
		const ground = testGround(32, bridged);
		let chunk: ForestChunk | undefined;
		for (let index = 0; index < 40 && !chunk?.timber.length; index++)
			chunk = generateBareChunk(index, 5, ground, bridged);
		const plank = chunk?.timber.find((timber) => timber.length === config.singletrack.deckWidth);
		if (!chunk || !plank)
			throw new Error("Expected a boardwalk with planks.");

		const location: TrailLocation = { along: 0, lateral: 0 };
		ground.trail.locate(plank.x, plank.z, chunk.start - 10, chunk.end + 10, location);

		expect(plank.y + plank.height / 2).toBeCloseTo(ground.deckAt(location.along, 0), 2);
	});

	it("keeps roots and tread rocks off boardwalks and their approaches", { timeout: slowTestTimeout }, () => {
		const ground = testGround(33, bridged);
		const location: TrailLocation = { along: 0, lateral: 0 };
		let checked = 0;
		for (let index = 0; index < 40; index++) {
			const chunk = generateBareChunk(index, 6, ground, bridged);
			for (const item of [...chunk.roots, ...chunk.rocks]) {
				ground.trail.locate(item.x, item.z, chunk.start - 5, chunk.end + 5, location);
				if (Math.abs(location.lateral) >= config.singletrack.width)
					continue;

				expect(ground.profile.nearBoardwalk(location.along)).toBe(false);
				checked++;
			}
		}

		expect(checked).toBeGreaterThan(0);
	});
});

describe("trail features on jumps", () => {
	const jumping = withConfig({ singletrack: { jumpChance: 1, bridgeChance: 0, rockGardenChance: 1, markerChance: 0 } });

	it("keeps roots and tread rocks off jump lines and their approaches", { timeout: slowTestTimeout }, () => {
		const ground = testGround(34, jumping);
		const location: TrailLocation = { along: 0, lateral: 0 };
		let checked = 0;
		for (let index = 0; index < 40; index++) {
			const chunk = generateBareChunk(index, 9, ground, jumping);
			for (const item of [...chunk.roots, ...chunk.rocks]) {
				ground.trail.locate(item.x, item.z, chunk.start - 5, chunk.end + 5, location);
				if (Math.abs(location.lateral) >= config.singletrack.width)
					continue;

				expect(ground.profile.nearJump(location.along)).toBe(false);
				checked++;
			}
		}

		expect(checked).toBeGreaterThan(0);
	});
});

describe("trail markers", () => {
	const marked = withConfig({ singletrack: { markerChance: 1, bridgeChance: 0 } });

	it("puts a plate, a difficulty symbol and an arrow on every marker", () => {
		const ground = testGround(41, marked);
		for (let index = 0; index < 10; index++) {
			const chunk = generateBareChunk(index, 7, ground, marked);
			const shapes = chunk.signs.map((piece) => piece.shape).sort();

			expect(shapes).toHaveLength(3);
			expect(shapes).toContain(SignShape.Plate);
			expect(shapes).toContain(SignShape.Arrow);
			expect(shapes.filter((shape) => shape === SignShape.Disc || shape === SignShape.Square)).toHaveLength(1);
		}
	});

	it("keeps each marker's post apart from the boardwalk timber", () => {
		const ground = testGround(41, marked);
		for (let index = 0; index < 10; index++) {
			const chunk = generateBareChunk(index, 7, ground, marked);

			expect(chunk.markerPosts).toHaveLength(1);
			expect(chunk.timber).toHaveLength(0);
		}
	});

	it("points the arrow towards the side the trail turns", { timeout: slowTestTimeout }, () => {
		const ground = testGround(42, marked);
		const location: TrailLocation = { along: 0, lateral: 0 };
		let turns = 0;
		for (let index = 0; index < 40; index++) {
			const chunk = generateBareChunk(index, 8, ground, marked);
			const arrow = chunk.signs.find((piece) => piece.shape === SignShape.Arrow);
			if (!arrow)
				continue;

			ground.trail.locate(arrow.x, arrow.z, chunk.start - 5, chunk.end + 5, location);
			const headingAhead = ground.trail.sample(location.along + 8, { x: 0, z: 0, heading: 0 }).heading;
			const turn = headingAhead - ground.trail.sample(location.along, { x: 0, z: 0, heading: 0 }).heading;
			if (Math.abs(turn) > 0.5) {
				turns++;
				expect(Math.sign(arrow.spin)).toBe(-Math.sign(turn));
			}
		}

		expect(turns).toBeGreaterThan(0);
	});
});
