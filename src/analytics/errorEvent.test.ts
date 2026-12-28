import { describe, expect, it } from "vitest";
import { AnalyticsEventName } from "@/types/Analytics";
import { errorEvent } from "./errorEvent";

describe("errorEvent", () => {
	it("records an error's name and message", () => {
		expect(errorEvent(new TypeError("Cannot read properties of null"))).toEqual({
			name: AnalyticsEventName.Error,
			item: "TypeError",
			detail: "Cannot read properties of null",
		});
	});

	it("cuts a long message to two hundred characters", () => {
		const event = errorEvent(new Error("x".repeat(500)));

		expect(event.name === AnalyticsEventName.Error && event.detail).toHaveLength(200);
	});

	it("records a route's error response by its status", () => {
		const response = { status: 404, statusText: "Not Found", internal: true, data: "No route matches" };

		expect(errorEvent(response)).toEqual({ name: AnalyticsEventName.Error, item: "RouteErrorResponse", detail: "404 Not Found" });
	});

	it("describes a thrown value that is not an Error", () => {
		expect(errorEvent("")).toEqual({ name: AnalyticsEventName.Error, item: "string", detail: "(none)" });
	});
});
