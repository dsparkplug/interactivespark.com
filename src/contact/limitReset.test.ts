import { describe, expect, it } from "vitest";
import { limitResetTime } from "./limitReset";

describe("limitResetTime", () => {
	it.each([
		{ case: "later the same morning in Canberra", now: Date.UTC(2026, 10, 3, 21, 30), timeZone: "Australia/Sydney", expected: "11:00 am today" },
		{ case: "the next morning in Canberra", now: Date.UTC(2026, 10, 3, 9, 30), timeZone: "Australia/Sydney", expected: "11:00 am tomorrow" },
		{ case: "the same evening in New York", now: Date.UTC(2026, 10, 3, 15, 0), timeZone: "America/New_York", expected: "7:00 pm today" },
		{ case: "the next evening in New York", now: Date.UTC(2026, 10, 4, 1, 0), timeZone: "America/New_York", expected: "7:00 pm tomorrow" },
		{ case: "midnight in London", now: Date.UTC(2026, 10, 3, 12, 0), timeZone: "Europe/London", expected: "12:00 am tomorrow" },
	])("gives the next UTC midnight as $case", ({ now, timeZone, expected }) => {
		expect(limitResetTime(now, timeZone)).toBe(expected);
	});

	it("gives a full day's wait just after midnight UTC", () => {
		expect(limitResetTime(Date.UTC(2026, 10, 4, 0, 0), "UTC")).toBe("12:00 am tomorrow");
	});
});
