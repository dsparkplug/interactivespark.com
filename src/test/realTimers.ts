import { afterEach, vi } from "vitest";

// Every test project installs this, so a test that fakes timers gets the real ones back however it ends.
afterEach(() => {
	vi.useRealTimers();
});
