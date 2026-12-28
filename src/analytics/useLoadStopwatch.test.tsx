import { render, renderHook } from "@testing-library/react";
import { type ReactNode, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { useLoadStopwatch } from "./useLoadStopwatch";

// Stands in for the forest, which can end loading from its first passive effect, such as in test mode.
function EndsLoadingAtOnce({ loadElapsed, onLoaded }: { loadElapsed: () => number; onLoaded: (ms: number) => void }): ReactNode {
	useEffect(() => onLoaded(loadElapsed()), [loadElapsed, onLoaded]);
	return null;
}

function Home({ search, onLoaded }: { search: string; onLoaded: (ms: number) => void }): ReactNode {
	const loadElapsed = useLoadStopwatch(search);
	return <EndsLoadingAtOnce key={search} loadElapsed={loadElapsed} onLoaded={onLoaded} />;
}

describe("useLoadStopwatch", () => {
	it("counts from when the home page mounts", () => {
		const now = vi.spyOn(performance, "now").mockReturnValue(1000);
		const { result } = renderHook(() => useLoadStopwatch(""));

		now.mockReturnValue(2500);

		expect(result.current()).toBe(1500);
	});

	it("starts counting again for a new key", () => {
		const now = vi.spyOn(performance, "now").mockReturnValue(1000);
		const { result, rerender } = renderHook(({ key }) => useLoadStopwatch(key), { initialProps: { key: "?seed=1" } });
		now.mockReturnValue(2000);

		rerender({ key: "?seed=2" });
		now.mockReturnValue(2500);

		expect(result.current()).toBe(500);
	});

	it("has the new count running before a rebuilt forest can end loading from its effects", () => {
		const now = vi.spyOn(performance, "now").mockReturnValue(1000);
		const onLoaded = vi.fn();
		const { rerender } = render(<Home search="?seed=1" onLoaded={onLoaded} />);
		now.mockReturnValue(5000);

		rerender(<Home search="?seed=2" onLoaded={onLoaded} />);

		expect(onLoaded).toHaveBeenLastCalledWith(0);
	});
});
