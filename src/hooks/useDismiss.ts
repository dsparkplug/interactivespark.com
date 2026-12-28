import { type RefObject, useEffect } from "react";
import { useEscape } from "./useEscape";

// Closes an open popover when the visitor presses outside it or presses Escape, then returns focus to its button. Escape
// closes only the innermost popover, so focus returns to a button that stays visible.
export function useDismiss(
	open: boolean,
	setOpen: (open: boolean) => void,
	rootRef: RefObject<HTMLElement | null>,
	buttonRef: RefObject<HTMLElement | null>,
): void {
	useEscape(open, () => {
		setOpen(false);
		buttonRef.current?.focus();
	});

	useEffect(() => {
		if (!open)
			return;

		const handlePointer = (event: PointerEvent): void => {
			if (event.target instanceof Node && !rootRef.current?.contains(event.target))
				setOpen(false);
		};
		document.addEventListener("pointerdown", handlePointer);
		return () => document.removeEventListener("pointerdown", handlePointer);
	}, [open, setOpen, rootRef]);
}
