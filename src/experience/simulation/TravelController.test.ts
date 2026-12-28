import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import type { ExperienceConfig } from "../config/schema";
import { TravelController, type TravelInput } from "./TravelController";

const config: ExperienceConfig = defaultConfig;
// Travelling down the trail on the ground, unless the test says otherwise.
function travelling(overrides: Partial<TravelInput> = {}): Readonly<TravelInput> {
	return {
		guide: 1,
		approachFactor: 0,
		arrival: 1,
		reverseFactor: 0,
		pointerX: 0,
		isMoving: true,
		braking: false,
		airborne: false,
		backstop: Number.NEGATIVE_INFINITY,
		...overrides,
	};
}

describe("TravelController", () => {
	it("travels faster with a higher guide, up to the maximum speed", () => {
		const slow = new TravelController();
		const fast = new TravelController();

		runFrames(10, () => {
			slow.update(travelling({ guide: 0.5 }), frame, config.travel);
			fast.update(travelling({ guide: 5 }), frame, config.travel);
		});

		expect(slow.speed).toBeCloseTo(config.travel.maxSpeed * 0.5, 2);
		expect(fast.speed).toBeCloseTo(config.travel.maxSpeed, 2);
	});

	it("keeps a finite speed through a zero-length frame with no room left to arrive", () => {
		const travel = new TravelController();
		runFrames(1, () => travel.update(travelling(), frame, config.travel));

		travel.update(travelling({ arrival: 0 }), 0, config.travel);
		travel.update(travelling(), frame, config.travel);

		expect(travel.speed).not.toBeNaN();
		expect(travel.distance).not.toBeNaN();
	});

	it("coasts to a stop when paused", () => {
		const travel = new TravelController();
		runFrames(2, () => travel.update(travelling(), frame, config.travel));

		runFrames(10, () => travel.update(travelling({ guide: 0, isMoving: false }), frame, config.travel));

		expect(travel.speed).toBeLessThan(0.01);
		expect(travel.distance).toBeGreaterThan(0);
	});

	it("stops within the distance the arrival limit allows, even from full speed", () => {
		const settings = config.travel;
		const travel = new TravelController();
		runFrames(5, () => travel.update(travelling(), frame, settings));
		const stoppingPoint = travel.distance + 3;
		const arrival = (): number =>
			Math.min(1, Math.sqrt(2 * settings.approachDeceleration * Math.max(0, stoppingPoint - travel.distance)) / settings.maxSpeed);

		runFrames(5, () => travel.update(travelling({ arrival: arrival() }), frame, settings));

		expect(travel.distance).toBeLessThan(stoppingPoint + 0.01);
		expect(travel.speed).toBeLessThan(0.01);
	});

	it("brakes to a stop faster than it coasts from the same speed", () => {
		const secondsToStop = (braking: boolean): number => {
			const travel = new TravelController();
			runFrames(5, () => travel.update(travelling(), frame, config.travel));
			let frames = 0;
			while (travel.speed > 0.05 && frames < 1200) {
				travel.update(travelling({ guide: braking ? 1 : 0, isMoving: braking, braking }), frame, config.travel);
				frames++;
			}
			return frames * frame;
		};

		const braking = secondsToStop(true);
		const coasting = secondsToStop(false);

		expect(braking).toBeLessThan(1.5);
		expect(coasting).toBeGreaterThan(braking * 2);
	});

	it("carries at least the air carry speed through the air when paused", () => {
		const travel = new TravelController();
		runFrames(2, () => travel.update(travelling(), frame, config.travel));

		runFrames(10, () => travel.update(
			travelling({ guide: 0, arrival: 0, isMoving: false, airborne: true }),
			frame,
			config.travel,
		));

		expect(travel.speed).toBeGreaterThanOrEqual(config.travel.airCarry * config.travel.maxSpeed - 1e-6);
	});

	it("ignores the brake until it lands", () => {
		const travel = new TravelController();
		runFrames(2, () => travel.update(travelling(), frame, config.travel));

		runFrames(2, () => travel.update(travelling({ reverseFactor: 1, braking: true, airborne: true }), frame, config.travel));
		const inTheAir = travel.speed;
		runFrames(2, () => travel.update(travelling({ reverseFactor: 1, braking: true }), frame, config.travel));

		expect(inTheAir).toBeGreaterThan(0);
		expect(travel.speed).toBeLessThan(0);
	});

	it("stops backing up once the brake lets go, while the backward speed is still easing to rest", () => {
		const travel = new TravelController();
		runFrames(5, () => travel.update(travelling(), frame, config.travel));
		const reversing = travelling({ guide: 0, reverseFactor: 1, isMoving: false, braking: true });
		runFrames(3, () => travel.update(reversing, frame, config.travel));
		const whileBraking = travel.backingUp;

		runFrames(10, () => travel.update(travelling({ guide: 0, isMoving: false }), frame, config.travel));

		expect(whileBraking).toBe(true);
		expect(travel.backingUp).toBe(false);
		expect(travel.speed).toBeLessThan(0);
	});

	it("never reverses past the backstop", () => {
		const travel = new TravelController();
		runFrames(5, () => travel.update(travelling(), frame, config.travel));
		const backstop = travel.distance - 2;

		runFrames(20, () => travel.update(
			travelling({ guide: 0, reverseFactor: 1, isMoving: false, braking: true, backstop }),
			frame,
			config.travel,
		));

		expect(travel.distance).toBeGreaterThanOrEqual(backstop);
		expect(travel.distance).toBeCloseTo(backstop, 2);
	});
});
