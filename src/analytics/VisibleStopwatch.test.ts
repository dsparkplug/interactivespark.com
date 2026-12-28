// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setVisibility } from "../test/visibility";
import { VisibleStopwatch } from "./VisibleStopwatch";

describe("VisibleStopwatch", () => {
	let time: number;
	let stopwatch: VisibleStopwatch | null;

	beforeEach(() => {
		time = 0;
		stopwatch = null;
		setVisibility("visible");
	});

	afterEach(() => {
		stopwatch?.stop();
	});

	it("counts the time while the page stays visible", () => {
		stopwatch = new VisibleStopwatch(() => time);

		time = 1500;

		expect(stopwatch.elapsed).toBe(1500);
	});

	it("leaves out the time the page was hidden", () => {
		stopwatch = new VisibleStopwatch(() => time);
		time = 1000;
		setVisibility("hidden");
		time = 9000;
		setVisibility("visible");

		time = 9500;

		expect(stopwatch.elapsed).toBe(1500);
	});

	it("starts counting only once a page opened in the background is shown", () => {
		setVisibility("hidden");
		stopwatch = new VisibleStopwatch(() => time);
		time = 4000;
		setVisibility("visible");

		time = 4250;

		expect(stopwatch.running).toBe(true);
		expect(stopwatch.elapsed).toBe(250);
	});

	it("tells its owner each time the visibility changes", () => {
		const onChange = vi.fn();
		stopwatch = new VisibleStopwatch(() => time, onChange);

		setVisibility("hidden");
		setVisibility("visible");

		expect(onChange).toHaveBeenCalledTimes(2);
	});
});
