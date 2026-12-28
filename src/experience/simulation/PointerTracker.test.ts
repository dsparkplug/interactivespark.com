import { describe, expect, it } from "vitest";
import { frame, runFrames } from "../../test/frames";
import { PointerTracker } from "./PointerTracker";

describe("PointerTracker", () => {
	it("reports a smoothed speed that approaches the true speed", () => {
		const tracker = new PointerTracker();
		let x = 0;

		runFrames(1, () => {
			x += 0.5 * frame;
			tracker.setPosition(x, 0);
			tracker.tick(frame, 0.1);
		});

		expect(tracker.speed).toBeCloseTo(0.5, 2);
	});

	it("decays to near zero speed after the pointer stops", () => {
		const tracker = new PointerTracker();
		tracker.setPosition(0.5, 0);
		tracker.tick(frame, 0.1);

		runFrames(1, () => tracker.tick(frame, 0.1));

		expect(tracker.speed).toBeLessThan(0.01);
	});

	it("clamps positions to the view", () => {
		const tracker = new PointerTracker();

		tracker.moveBy(5, -5);

		expect([tracker.x, tracker.y]).toEqual([1, -1]);
	});
});
