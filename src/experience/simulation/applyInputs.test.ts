import { describe, expect, it } from "vitest";
import { frame } from "../../test/frames";
import { applyInputs, type GuideInput } from "./applyInputs";
import { FrameClock } from "./FrameClock";
import { PointerTracker } from "./PointerTracker";

const maxDelta = 0.1;

interface FakeInput extends GuideInput {
	steps: number[];
}

function input(state: Partial<Pick<GuideInput, "engaged" | "braking" | "brakeDrag">> = {}): FakeInput {
	const steps: number[] = [];
	return {
		engaged: false,
		braking: false,
		brakeDrag: null,
		...state,
		steps,
		update: (dt) => steps.push(dt),
	};
}

function target(): { pointer: PointerTracker; clock: FrameClock } {
	return { pointer: new PointerTracker(), clock: new FrameClock(maxDelta) };
}

describe("applyInputs", () => {
	it("holds the pointer while any input is engaged", () => {
		const simulation = target();

		applyInputs([input(), input({ engaged: true }), input()], simulation, frame);

		expect(simulation.pointer.held).toBe(true);
	});

	it("lets go of the pointer once no input is engaged", () => {
		const simulation = target();
		applyInputs([input({ engaged: true })], simulation, frame);

		applyInputs([input(), input()], simulation, frame);

		expect(simulation.pointer.held).toBe(false);
	});

	it("brakes while any input brakes", () => {
		const simulation = target();

		applyInputs([input(), input(), input({ braking: true })], simulation, frame);

		expect(simulation.pointer.braking).toBe(true);
	});

	it("takes the brake drag from an input that measures one when an earlier input brakes without measuring", () => {
		const simulation = target();
		const mouse = input({ braking: true });
		const touch = input({ braking: true, brakeDrag: 0.3 });

		applyInputs([mouse, touch, input()], simulation, frame);

		expect(simulation.pointer.brakeDrag).toBe(0.3);
	});

	it("takes the brake drag from the earlier input when two inputs measure one", () => {
		const simulation = target();

		applyInputs([input({ braking: true, brakeDrag: 0.2 }), input({ braking: true, brakeDrag: 0.6 })], simulation, frame);

		expect(simulation.pointer.brakeDrag).toBe(0.2);
	});

	it("measures the brake drag from the guide when no input measures one", () => {
		const simulation = target();
		simulation.pointer.setPosition(0, 0.5);
		applyInputs([input({ braking: true })], simulation, frame);

		simulation.pointer.setPosition(0, 0.1);

		expect(simulation.pointer.brakeDrag).toBeCloseTo(0.4);
	});

	it("moves every input by the clamped step the simulation is about to take", () => {
		const simulation = target();
		const first = input();
		const second = input();

		applyInputs([first, second], simulation, 5);
		applyInputs([first, second], simulation, Number.NaN);

		expect(first.steps).toEqual([maxDelta, 0]);
		expect(second.steps).toEqual([maxDelta, 0]);
	});

	it("leaves the clock for the simulation to advance", () => {
		const simulation = target();

		applyInputs([input()], simulation, frame);

		expect(simulation.clock.frameCount).toBe(0);
		expect(simulation.clock.elapsed).toBe(0);
	});
});
