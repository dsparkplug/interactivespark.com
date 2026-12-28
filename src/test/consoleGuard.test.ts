import { describe, expect, it, vi } from "vitest";
import { takeUnexpectedOutput } from "./consoleGuard";

describe("the console guard", () => {
	it("notes a warning and an error that no test asked for", () => {
		console.warn("first", 2);
		console.error(new Error("second"));

		expect(takeUnexpectedOutput()).toEqual(["console.warn: first 2", "console.error: Error: second"]);
	});

	it("leaves alone a warning that the test spies on", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		console.warn("expected");

		expect(warn).toHaveBeenCalledOnce();
		expect(takeUnexpectedOutput()).toEqual([]);
	});
});
