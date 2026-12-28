import { vi } from "vitest";

// Shows or hides the page as a browser would, which jsdom never does. restoreMocks puts the real state back.
export function setVisibility(state: DocumentVisibilityState): void {
	vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
	document.dispatchEvent(new Event("visibilitychange"));
}
