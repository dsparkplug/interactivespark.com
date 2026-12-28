import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { stubMatchMedia } from "./matchMedia";

// jsdom does no layout, so nothing ever resizes.
class InertResizeObserver {
	observe(): void { /* no layout */ }
	unobserve(): void { /* no layout */ }
	disconnect(): void { /* no layout */ }
}

// React Router's ScrollRestoration calls this on navigation, and jsdom logs "Not implemented" for it.
function inertScrollTo(): void { /* no layout */ }

beforeEach(() => {
	vi.stubGlobal("ResizeObserver", InertResizeObserver);
	vi.stubGlobal("scrollTo", inertScrollTo);
	stubMatchMedia(() => false);
});

afterEach(() => {
	cleanup();
});
