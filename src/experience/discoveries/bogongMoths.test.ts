import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import defaults from "../config/experience.json";
import presets from "../config/presets.json";
import { ConfigLayerId, resolveConfig } from "../config/resolveConfig";
import { mothLimit } from "../config/schema";
import { QualityLevel } from "../types/QualityLevel";
import { SceneStep } from "../types/ShelterScene";
import { layMothRests, leaveDirection, mothClock, mothLeavingTime, mothReach, mothStirTime, peelTime } from "./bogongMoths";
import { innerRadius, openingHalfAngle, roofUnderside, windowLow } from "./shelterLayout";

const settings = defaultConfig.discoveries.moths;

describe("layMothRests", () => {
	const rests = layMothRests(mothLimit, 7);

	it("rests every moth inside the shelter, under the roof and above the windows", () => {
		for (let index = 0; index < mothLimit; index++) {
			const x = rests.position[index * 3] ?? Number.NaN;
			const y = rests.position[index * 3 + 1] ?? Number.NaN;
			const z = rests.position[index * 3 + 2] ?? Number.NaN;

			expect(Math.hypot(x, z)).toBeLessThan(innerRadius);
			expect(y).toBeLessThan(roofUnderside);
			expect(y).toBeGreaterThan(windowLow);
		}
	});

	it("keeps every moth to the back wall's side, well away from the opening", () => {
		for (let index = 0; index < mothLimit; index++) {
			const x = rests.position[index * 3] ?? Number.NaN;
			const z = rests.position[index * 3 + 2] ?? Number.NaN;

			expect(Math.abs(Math.atan2(z, x))).toBeGreaterThan(openingHalfAngle + 0.5);
		}
	});

	it("orders the moths from the middle of the patch outwards, so a smaller count keeps the middle", () => {
		const ripples = Array.from(rests.ripple);

		expect(ripples).toEqual([...ripples].sort((a, b) => a - b));
		expect(ripples.at(-1)).toBe(1);
		expect(Array.from(layMothRests(10, 7).position)).toEqual(Array.from(rests.position.slice(0, 30)));
	});

	it("gives every moth a unit normal and heading at right angles to each other", () => {
		for (let index = 0; index < mothLimit; index++) {
			const normal = Array.from(rests.normal.slice(index * 3, index * 3 + 3));
			const heading = Array.from(rests.heading.slice(index * 3, index * 3 + 3));

			expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
			expect(Math.hypot(...heading)).toBeCloseTo(1, 5);
			expect(normal.reduce((sum, value, axis) => sum + value * (heading[axis] ?? 0), 0)).toBeCloseTo(0, 5);
		}
	});

	it("lays the same patch for the same seed", () => {
		expect(layMothRests(50, 3)).toEqual(layMothRests(50, 3));
	});
});

describe("mothClock", () => {
	it("stands still while the moths wait for the torch", () => {
		expect(mothClock({ step: SceneStep.Waiting, time: 4 }, settings)).toBe(0);
		expect(mothClock(null, settings)).toBe(0);
	});

	it("runs on without a break from stirring into playing", () => {
		const stirTime = mothStirTime(settings);

		expect(mothClock({ step: SceneStep.Stirring, time: stirTime - 0.1 }, settings)).toBeCloseTo(stirTime - 0.1);
		expect(mothClock({ step: SceneStep.Playing, time: 0.1 }, settings)).toBeCloseTo(stirTime + 0.1);
	});
});

describe("mothReach", () => {
	it("follows the spark out to the follow reach when the moths stirred near the shelter", () => {
		expect(mothReach(1, settings)).toBe(settings.followReach);
	});

	it("follows the spark a margin beyond where it stood when the moths stirred from further off", () => {
		const stirDistance = settings.followReach + 1;

		expect(mothReach(stirDistance, settings)).toBe(stirDistance + settings.reachMargin);
	});
});

describe("mothLeavingTime", () => {
	it("lasts until the last moth to peel away has flown far enough to fade out", () => {
		const last = settings.leaveSpread + peelTime;

		expect(mothLeavingTime(settings)).toBeCloseTo(last + settings.leaveDistance / settings.leaveSpeed);
	});
});

describe("leaveDirection", () => {
	it("heads west along +x for a bearing of 270, climbing a little", () => {
		const out = { x: 0, y: 0, z: 0 };

		leaveDirection(270, out);

		expect(out.x).toBeGreaterThan(0.9);
		expect(out.y).toBeGreaterThan(0);
		expect(out.z).toBeCloseTo(0, 6);
		expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(1, 6);
	});
});

describe("the moths' buffer", () => {
	it.each(Object.values(QualityLevel))("holds every moth at %s quality, with or without reduced motion", (level) => {
		const { config } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Quality]: presets.quality[level],
			[ConfigLayerId.ReducedMotion]: presets.reducedMotion,
		});
		const { config: moving } = resolveConfig({ [ConfigLayerId.Defaults]: defaults, [ConfigLayerId.Quality]: presets.quality[level] });

		expect(config.discoveries.moths.count).toBeLessThanOrEqual(mothLimit);
		expect(moving.discoveries.moths.count).toBeLessThanOrEqual(mothLimit);
	});
});
