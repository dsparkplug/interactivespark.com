import { useEffect, useEffectEvent } from "react";

// What Escape closes, innermost last. One listener serves them all, because React can redraw between two listeners of
// the same key press, and the second would then see the next one down as innermost and close that too.
const closers: (() => void)[] = [];

function closeInnermost(event: KeyboardEvent): void {
	if (event.key === "Escape")
		closers.at(-1)?.();
}

// Closes something open when the visitor presses Escape, unless something opened inside or after it is still open. One
// that `yields` also waits for everything opened before it.
export function useEscape(open: boolean, onEscape: () => void, yields = false): void {
	const close = useEffectEvent(onEscape);
	useEffect(() => {
		if (!open)
			return;

		const closer = (): void => close();
		if (yields)
			closers.unshift(closer);
		else
			closers.push(closer);
		document.addEventListener("keydown", closeInnermost);
		return () => {
			closers.splice(closers.indexOf(closer), 1);
			if (closers.length === 0)
				document.removeEventListener("keydown", closeInnermost);
		};
	}, [open, yields]);
}
