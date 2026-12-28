import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import type { ExperienceConfig } from "../config/schema";
import { MovementState } from "../types/MovementState";
import { MovementStateMachine } from "./MovementStateMachine";

const config: ExperienceConfig = defaultConfig;

describe("MovementStateMachine", () => {
	const settings = config.movement;

	function stillFor(machine: MovementStateMachine, seconds: number): void {
		runFrames(seconds, () => machine.update(0, frame, settings));
	}

	it("moves through the pause states as stillness lengthens", () => {
		const machine = new MovementStateMachine();
		const seen: MovementState[] = [];

		runFrames(3.2, () => {
			if (machine.update(0, frame, settings))
				seen.push(machine.state);
		});

		expect(seen).toEqual([MovementState.ShortPause, MovementState.MediumPause, MovementState.LongPause]);
	});

	it("returns to moving as soon as the track factor reaches the move threshold", () => {
		const machine = new MovementStateMachine();
		stillFor(machine, 2);

		const changed = machine.update(settings.moveFactor, frame, settings);

		expect(changed).toBe(true);
		expect(machine.state).toBe(MovementState.Moving);
		expect(machine.stillTime).toBe(0);
	});

	it("holds its still time for track factors inside the hysteresis band", () => {
		const machine = new MovementStateMachine();
		stillFor(machine, 1);
		const before = machine.stillTime;
		const between = (settings.stillFactor + settings.moveFactor) / 2;

		runFrames(0.5, () => machine.update(between, frame, settings));

		expect(machine.stillTime).toBe(before);
		expect(machine.state).toBe(MovementState.ShortPause);
	});

	it("does not leave Moving from a single slow frame shorter than the short pause", () => {
		const machine = new MovementStateMachine();

		machine.update(0, settings.shortPause / 2, settings);

		expect(machine.state).toBe(MovementState.Moving);
	});
});
