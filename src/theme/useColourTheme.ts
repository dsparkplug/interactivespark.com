import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ColourTheme } from "@/types/ColourTheme";
import { useColourThemeStore } from "./colourThemeStore";

export const prefersLightQuery = "(prefers-color-scheme: light)";

export function useColourTheme(): ColourTheme {
	const chosen = useColourThemeStore((state) => state.chosen);
	const prefersLight = useMediaQuery(prefersLightQuery);
	if (chosen)
		return chosen;
	return prefersLight ? ColourTheme.Light : ColourTheme.Dark;
}
