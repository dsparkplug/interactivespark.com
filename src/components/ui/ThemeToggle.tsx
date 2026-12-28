import type { ReactNode } from "react";
import { useTouchTooltip } from "@/hooks/useTouchTooltip";
import { useColourThemeStore } from "@/theme/colourThemeStore";
import { useColourTheme } from "@/theme/useColourTheme";
import { ColourTheme } from "@/types/ColourTheme";
import styles from "./ThemeToggle.module.css";

const otherTheme: Record<ColourTheme, ColourTheme> = {
	[ColourTheme.Dark]: ColourTheme.Light,
	[ColourTheme.Light]: ColourTheme.Dark,
};

const switchLabels: Record<ColourTheme, string> = {
	[ColourTheme.Dark]: "Switch to dark mode",
	[ColourTheme.Light]: "Switch to light mode",
};

function SunIcon(): ReactNode {
	return (
		<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
			<g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
				<circle cx="12" cy="12" r="4" />
				<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
			</g>
		</svg>
	);
}

function MoonIcon(): ReactNode {
	return (
		<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
			<path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
		</svg>
	);
}

// The icon shows the theme a click switches to, matching the tooltip.
export function ThemeToggle(): ReactNode {
	const theme = useColourTheme();
	const choose = useColourThemeStore((state) => state.choose);
	const touchTooltip = useTouchTooltip();
	const next = otherTheme[theme];
	return (
		<button
			type="button"
			className={styles.toggle}
			aria-label={switchLabels[next]}
			data-label={switchLabels[next]}
			data-touch-tooltip={touchTooltip.shown}
			{...touchTooltip.handlers}
			onClick={() => choose(next)}
		>
			{next === ColourTheme.Light ? <SunIcon /> : <MoonIcon />}
		</button>
	);
}
