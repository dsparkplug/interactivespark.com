import { Color } from "three";
import { describe, expect, it, vi } from "vitest";
import { setColour, stylesheetColour } from "./colour";

describe("setColour", () => {
	it("gives the same colour as parsing the string", () => {
		const target = new Color();

		setColour(target, "#ff9a5a");

		expect(target.equals(new Color("#ff9a5a"))).toBe(true);
	});

	it("sets the colour again after the target has been changed", () => {
		const target = new Color();
		setColour(target, "#204060").lerp(new Color("#ffffff"), 0.5);

		setColour(target, "#204060");

		expect(target.equals(new Color("#204060"))).toBe(true);
	});
});

describe("stylesheetColour", () => {
	it("reads the colour from the token in the site's stylesheet", () => {
		vi.stubGlobal("document", { documentElement: {} });
		vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: (name: string) => (name === "--colour-test" ? " #3366cc" : "") }));

		const colour = stylesheetColour("--colour-test", "#ffd38a");

		expect(colour.equals(new Color("#3366cc"))).toBe(true);
	});

	it("falls back to the given colour when no stylesheet sets the token", () => {
		vi.stubGlobal("document", { documentElement: {} });
		vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));

		const colour = stylesheetColour("--colour-test", "#ffd38a");

		expect(colour.equals(new Color("#ffd38a"))).toBe(true);
	});
});
