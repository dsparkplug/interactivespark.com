// Every write saves a store's whole state, so a tab that missed another tab's write would undo it with its next one.
// Reading the other tab's write back at once keeps both. The browser sends this event only to the other tabs.
// A removed key is a write too, so a store's merge must treat a missing value as empty state, not keep its own.
export function followOtherTabs(key: string, rehydrate: () => unknown): void {
	if (typeof window === "undefined")
		return;

	window.addEventListener("storage", (event) => {
		if (event.key === key)
			void rehydrate();
	});
}
