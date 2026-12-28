import { useEffect } from "react";
import { forestElementId } from "@/experience/forestElementId";

const arrowKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

// Controls that use the arrow keys themselves, such as a group of radio buttons or a text field, and panels the visitor
// opens, which scroll with them.
const keepsArrows = "input, textarea, select, [contenteditable], [role=radiogroup], [role=slider], [role=listbox], [role=tablist], "
	+ "[data-keeps-arrows]";

function forest(): HTMLElement | null {
	return document.getElementById(forestElementId);
}

// The forest hears keys only while it has focus. While it is on the page, an arrow key pressed on anything laid over it
// is passed on to it, and a click or tap on a button that has done its job hands focus back to it, so the arrows keep
// steering. A button that opens a panel keeps focus, and a press from the keyboard, whose click has no count, does too.
export function useKeysReachForest(): void {
	useEffect(() => {
		const passArrows = (event: KeyboardEvent): void => {
			const element = forest();
			const target = event.target;
			if (!element || event.defaultPrevented || !arrowKeys.has(event.key) || event.ctrlKey || event.altKey || event.metaKey)
				return;
			if (!(target instanceof Element) || element.contains(target) || target.closest(keepsArrows))
				return;

			event.preventDefault();
			element.focus();
			element.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, bubbles: true, cancelable: true }));
		};
		const returnFocus = (event: MouseEvent): void => {
			const element = forest();
			const button = event.target instanceof Element ? event.target.closest("button") : null;
			if (!element || !button || event.detail === 0 || element.contains(button) || button.hasAttribute("aria-expanded"))
				return;

			element.focus();
		};
		document.addEventListener("keydown", passArrows);
		document.addEventListener("click", returnFocus);
		return () => {
			document.removeEventListener("keydown", passArrows);
			document.removeEventListener("click", returnFocus);
		};
	}, []);
}
