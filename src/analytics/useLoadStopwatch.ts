import { useCallback, useLayoutEffect, useRef } from "react";
import { VisibleStopwatch } from "./VisibleStopwatch";

// Started by the home page, so the forest's load time includes downloading its code. A new key starts the count again,
// for a forest built again with other settings. The function it returns reads the visible milliseconds so far. A layout
// effect starts it, because the forest's passive effects run before the home page's and can end loading at once.
export function useLoadStopwatch(key: string): () => number {
	const stopwatch = useRef<VisibleStopwatch | null>(null);

	useLayoutEffect(() => {
		const started = new VisibleStopwatch();
		stopwatch.current = started;
		return () => started.stop();
	}, [key]);

	return useCallback(() => stopwatch.current?.elapsed ?? 0, []);
}
