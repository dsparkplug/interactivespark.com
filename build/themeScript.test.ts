// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { runInThisContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { colourThemeStorage, comfortStorage } from "../src/storage/storageKeys";
import { memoryStorage, throwingStorage } from "../src/test/storage";
import { ColourTheme } from "../src/types/ColourTheme";
import { MotionPreference } from "../src/types/MotionPreference";

const script = readFileSync(path.resolve(import.meta.dirname, "../public/theme.js"), "utf8");

// The script ships as a plain file in public/, outside the module graph, so it runs here as the browser runs it.
function runScript(): void {
	runInThisContext(script);
}

function runScriptAt(pathname: string, { prefersLight = false, stored = null as string | null } = {}): string | undefined {
	window.history.replaceState(null, "", pathname);
	vi.stubGlobal("matchMedia", (query: string) => ({ matches: prefersLight && query === "(prefers-color-scheme: light)" }));
	const storage = memoryStorage();
	if (stored)
		storage.setItem(colourThemeStorage.key, stored);
	vi.stubGlobal("localStorage", storage);
	runScript();
	return document.documentElement.dataset.theme;
}

describe("theme.js", () => {
	afterEach(() => {
		delete document.documentElement.dataset.theme;
		delete document.documentElement.dataset.reducedMotion;
		window.history.replaceState(null, "", "/");
	});

	it("follows the system preference on a text page until the visitor chooses", () => {
		expect(runScriptAt("/about", { prefersLight: true })).toBe(ColourTheme.Light);
	});

	it("uses the visitor's saved choice over the system preference", () => {
		expect(runScriptAt("/credits", { prefersLight: true, stored: ColourTheme.Dark })).toBe(ColourTheme.Dark);
	});

	it("ignores a saved value that is not a theme", () => {
		expect(runScriptAt("/privacy", { prefersLight: true, stored: "sepia" })).toBe(ColourTheme.Light);
	});

	it("keeps the forest dark whatever the visitor chose", () => {
		expect(runScriptAt("/", { prefersLight: true, stored: ColourTheme.Light })).toBe(ColourTheme.Dark);
	});

	it("falls back to the system preference when storage is blocked", () => {
		window.history.replaceState(null, "", "/about");
		vi.stubGlobal("matchMedia", () => ({ matches: true }));
		vi.stubGlobal("localStorage", throwingStorage());

		runScript();

		expect(document.documentElement.dataset.theme).toBe(ColourTheme.Light);
	});
});

describe("theme.js motion", () => {
	afterEach(() => {
		delete document.documentElement.dataset.reducedMotion;
	});

	function reducedMotion(systemReduced: boolean, motion?: MotionPreference): string | undefined {
		vi.stubGlobal("matchMedia", (query: string) => ({ matches: systemReduced && query === "(prefers-reduced-motion: reduce)" }));
		const storage = memoryStorage();
		if (motion)
			storage.setItem(comfortStorage.key, JSON.stringify({ state: { motion }, version: comfortStorage.version }));
		vi.stubGlobal("localStorage", storage);
		runScript();
		return document.documentElement.dataset.reducedMotion;
	}

	it("follows the system setting until the visitor chooses", () => {
		expect(reducedMotion(true)).toBe("true");
		expect(reducedMotion(false, MotionPreference.System)).toBe("false");
	});

	it("uses the visitor's choice over the system setting", () => {
		expect(reducedMotion(false, MotionPreference.Reduced)).toBe("true");
		expect(reducedMotion(true, MotionPreference.Full)).toBe("false");
	});
});
