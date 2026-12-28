import { onTestFinished } from "vitest";

// Counts the times a frame is given an address. Assigning one always loads the frame, even when it is unchanged.
export function countLoads(frame: HTMLElement): () => number {
	let loads = 0;
	const observer = new MutationObserver((records) => {
		loads += records.length;
	});
	observer.observe(frame, { attributeFilter: ["src"] });
	onTestFinished(() => observer.disconnect());
	return () => {
		loads += observer.takeRecords().length;
		return loads;
	};
}
