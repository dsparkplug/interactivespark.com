import { Color } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";

export type PaletteColour = keyof ExperienceConfig["palette"];

const parsed = new Map<string, Color>();
const limit = 256;

// Parsing a colour string runs regular expressions and allocates, and configuration colours are copied onto uniforms
// every frame, so each string is parsed once and copied from then on.
export function setColour(target: Color, value: string): Color {
	let colour = parsed.get(value);
	if (!colour) {
		if (parsed.size >= limit)
			parsed.clear();
		colour = new Color(value);
		parsed.set(value, colour);
	}
	return target.copy(colour);
}

// A colour token from the site's stylesheet, so a material can match the overlay. The fallback is the token's value, for
// where no stylesheet is loaded, as in the tests.
export function stylesheetColour(token: `--${string}`, fallback: string): Color {
	const colour = new Color(fallback);
	if (typeof document === "undefined")
		return colour;

	const value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
	if (value !== "")
		colour.setStyle(value);
	return colour;
}
