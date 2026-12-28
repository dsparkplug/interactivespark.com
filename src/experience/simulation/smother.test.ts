import { describe, expect, it } from "vitest";
import { advanceSmother, closeSmother, smother, SmotherStep } from "./smother";

const times = { smotherTime: 0.25, darkTime: 1.5, wakeTime: 1 };

describe("smother", () => {
	it("stays off, with the light as usual, until it is closed", () => {
		const state = smother();

		advanceSmother(state, 5, times);

		expect(state).toEqual({ step: SmotherStep.Off, time: 0, level: 0 });
	});

	it("puts the light out over smotherTime and holds it out", () => {
		const state = smother();
		closeSmother(state);

		advanceSmother(state, 0.125, times);
		const half = state.level;
		advanceSmother(state, 0.2, times);

		expect(half).toBeCloseTo(0.5);
		expect(state.step).toBe(SmotherStep.Dark);
		expect(state.level).toBe(1);
	});

	it("brings the light back after darkTime and turns off once it is back", () => {
		const state = smother();
		closeSmother(state);

		advanceSmother(state, 0.25 + 1.5 + 0.5, times);
		const returning = { step: state.step, level: state.level };
		advanceSmother(state, 0.5, times);

		expect(returning).toEqual({ step: SmotherStep.Returning, level: 0.5 });
		expect(state).toEqual({ step: SmotherStep.Off, time: 0, level: 0 });
	});

	it("is not closed again while it is already under way", () => {
		const state = smother();
		closeSmother(state);
		advanceSmother(state, 1, times);

		closeSmother(state);

		expect(state.step).toBe(SmotherStep.Dark);
	});

	it("goes straight to dark when it has no time to close", () => {
		const state = smother();
		closeSmother(state);

		advanceSmother(state, 0, { ...times, smotherTime: 0 });

		expect(state).toEqual({ step: SmotherStep.Dark, time: 0, level: 1 });
	});
});
