import { describe, expect, it, vi } from "vitest";
import { isTrackingEnabled, type TrackingEnvironment } from "./analytics";

const live: TrackingEnvironment = { search: "", hostname: "interactivespark.com", webdriver: false, dev: false, canBeacon: true };

describe("isTrackingEnabled", () => {
	it("tracks a production visit", () => {
		expect(isTrackingEnabled(live)).toBe(true);
	});

	it.each([
		["the dev server", { dev: true }],
		["localhost", { hostname: "localhost" }],
		["a .localhost name", { hostname: "forest.localhost" }],
		["an automated browser", { webdriver: true }],
		["test mode", { search: "?seed=1&test" }],
		["debug mode", { search: "?debug" }],
		["a browser without sendBeacon", { canBeacon: false }],
	])("does not track %s", (_, overrides: Partial<TrackingEnvironment>) => {
		expect(isTrackingEnabled({ ...live, ...overrides })).toBe(false);
	});

	it.each(["?analytics", "?analytics=1", "?analytics=on"])("tracks a local build when %s asks for it", (search) => {
		expect(isTrackingEnabled({ ...live, hostname: "localhost", dev: true, search })).toBe(true);
	});

	it.each(["?analytics=0", "?analytics=off"])("leaves a local build untracked when %s turns the switch off", (search) => {
		expect(isTrackingEnabled({ ...live, hostname: "localhost", dev: true, search })).toBe(false);
	});

	it("reports an unrecognised ?analytics value and leaves the switch off", () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

		const tracked = isTrackingEnabled({ ...live, hostname: "localhost", dev: true, search: "?analytics=maybe" });

		expect(tracked).toBe(false);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("?analytics=maybe"));
	});

	it.each(["?debug=0", "?test=off", "?debug=no&test=false"])("tracks a production visit when %s turns the switches off", (search) => {
		expect(isTrackingEnabled({ ...live, search })).toBe(true);
	});
});
