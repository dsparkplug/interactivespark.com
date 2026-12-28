import { vi } from "vitest";

// Stands in for matchMedia, which jsdom lacks, answering each media query from the given rule. No query ever changes.
export function stubMatchMedia(matches: (query: string) => boolean): void {
	vi.stubGlobal("matchMedia", (query: string) => ({
		matches: matches(query),
		media: query,
		onchange: null,
		addEventListener: () => undefined,
		removeEventListener: () => undefined,
		addListener: () => undefined,
		removeListener: () => undefined,
		dispatchEvent: () => false,
	}));
}
