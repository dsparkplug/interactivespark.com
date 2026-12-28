import { useLayoutEffect } from "react";
import type { ColourTheme } from "@/types/ColourTheme";

// A layout effect, so a page reached by in-app navigation never paints in the previous page's theme.
export function useDocumentTheme(theme: ColourTheme): void {
	useLayoutEffect(() => {
		const root = document.documentElement;
		root.dataset.theme = theme;
		const background = getComputedStyle(root).getPropertyValue("--colour-night-950").trim();
		if (background)
			document.querySelector("meta[name='theme-color']")?.setAttribute("content", background);
	}, [theme]);
}
