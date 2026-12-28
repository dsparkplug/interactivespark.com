import { describe, expect, it } from "vitest";
import { LoadingGate } from "./LoadingGate";

function run(gate: LoadingGate, pending: readonly number[], settleFrames: number): boolean[] {
	return pending.map((count) => gate.update(count, settleFrames));
}

describe("LoadingGate", () => {
	it("stays closed while downloads are pending", () => {
		const gate = new LoadingGate();

		const states = run(gate, [4, 3, 1, 1], 2);

		expect(states).toEqual([false, false, false, false]);
	});

	it("opens after the given number of consecutive frames with nothing pending", () => {
		const gate = new LoadingGate();

		const states = run(gate, [2, 0, 0, 0], 3);

		expect(states).toEqual([false, false, false, true]);
	});

	it("starts counting again when a new download begins before it opens", () => {
		const gate = new LoadingGate();

		const states = run(gate, [0, 0, 1, 0, 0, 0], 3);

		expect(states).toEqual([false, false, false, false, false, true]);
	});

	it("stays open once opened, even if more downloads start", () => {
		const gate = new LoadingGate();
		run(gate, [0, 0], 2);

		const states = run(gate, [5, 5], 2);

		expect(states).toEqual([true, true]);
	});
});
