import { useLayoutEffect } from "react";

// Keeps the root's reduced-motion attribute, which the CSS reads, in step with the visitor's choice. public/theme.js
// sets it first, before the page paints.
export function useDocumentReducedMotion(reduced: boolean): void {
	useLayoutEffect(() => {
		document.documentElement.dataset.reducedMotion = String(reduced);
	}, [reduced]);
}
