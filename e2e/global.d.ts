// The page's test hook on window, for code that Playwright runs in the browser.
import "../src/experience/types/SparkTestHook.ts";

declare global {
	interface Window {
		// Set by the gramophone test once the record player has shown.
		sawDiscChange?: boolean;
	}
}
