import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { degreesToRadians } from "../shared/math";
import { vec3 } from "../shared/vec3";
import { SceneStep, type ShelterScene } from "../types/ShelterScene";
import { bearingFromSeat, headTarget, type Shuffle, shuffleAt } from "./shadowPassenger";

const settings = defaultConfig.discoveries.shadow;
const playing = (time: number): ShelterScene => ({ step: SceneStep.Playing, time });

describe("the passenger's head", () => {
	it("looks off to one side until the scene plays", () => {
		const waiting = headTarget(null, 0.2, -1, settings);

		expect(waiting).toBeCloseTo(-degreesToRadians(settings.lookAway), 6);
	});

	it("turns towards the spark once the scene plays, no further than a neck turns", () => {
		const limit = degreesToRadians(settings.turnLimit);

		expect(headTarget(playing(1), 0.3, -1, settings)).toBeCloseTo(0.3, 6);
		expect(headTarget(playing(1), 3, -1, settings)).toBeCloseTo(limit, 6);
	});

	it("finds no turn needed for a point straight out from its seat, and opposite turns either side of it", () => {
		expect(bearingFromSeat(0, vec3(5, 1, 0))).toBeCloseTo(0, 6);
		expect(Math.sign(bearingFromSeat(0, vec3(5, 1, -2)))).toBe(-Math.sign(bearingFromSeat(0, vec3(5, 1, 2))));
	});
});

describe("the passenger's shuffle", () => {
	const out = { share: 0, lift: 0 };

	it("waits until the shuffle is due", () => {
		expect(shuffleAt(playing(settings.shuffleAfter - 0.1), settings, out)).toEqual({ share: 0, lift: 0 });
		expect(shuffleAt({ step: SceneStep.Stirring, time: 30 }, settings, out).share).toBe(0);
	});

	it("moves in steps, lifting off the seat during each, and ends the whole distance along", () => {
		const cycle = settings.shuffleStepTime + settings.shuffleRest;
		const at = (afterDue: number): Shuffle => shuffleAt(playing(settings.shuffleAfter + afterDue), settings, { share: 0, lift: 0 });
		const halfway = at(settings.shuffleStepTime / 2);
		const resting = at(settings.shuffleStepTime + settings.shuffleRest / 2);
		const done = at(cycle * settings.shuffleSteps + 1);

		expect(halfway.share).toBeCloseTo(0.5 / settings.shuffleSteps, 6);
		expect(halfway.lift).toBeGreaterThan(0);
		expect(resting.share).toBeCloseTo(1 / settings.shuffleSteps, 6);
		expect(resting.lift).toBeCloseTo(0, 6);
		expect(done).toEqual({ share: 1, lift: 0 });
	});

	it("moves in one go when it has a single step, as under reduced motion", () => {
		const single = withConfig({ discoveries: { shadow: { shuffleSteps: 1 } } }).discoveries.shadow;

		const resting = shuffleAt(playing(single.shuffleAfter + single.shuffleStepTime + 0.01), single, out);

		expect(resting.share).toBe(1);
	});
});
