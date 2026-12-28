// Interface laid over the forest, such as the tuning panel, is marked with data-overlay. Presses and keys that start
// there belong to that interface, so they must not guide, brake or pulse the spark.
export function startsInOverlay(event: Event): boolean {
	return event.target instanceof Element && event.target.closest("[data-overlay]") !== null;
}
