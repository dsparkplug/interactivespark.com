import type { ReactNode } from "react";
import { Outlet, ScrollRestoration, useLocation } from "react-router";
import { SiteVersion } from "@/components/ui/SiteVersion";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { homePage } from "@/content/pageMeta";
import { useDocumentReducedMotion } from "@/hooks/useDocumentReducedMotion";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { MusicControl } from "@/music/MusicControl";
import { useColourTheme } from "@/theme/useColourTheme";
import { useDocumentTheme } from "@/theme/useDocumentTheme";
import { ColourTheme } from "@/types/ColourTheme";

export function SiteShell(): ReactNode {
	const { pathname } = useLocation();
	const isHome = pathname === homePage.path;
	const theme = useColourTheme();
	// The forest is dark by design, so only the text pages take the visitor's theme.
	useDocumentTheme(isHome ? ColourTheme.Dark : theme);
	useDocumentReducedMotion(useReducedMotion());
	return (
		<>
			<ScrollRestoration />
			<Outlet />
			<MusicControl leadingButton={!isHome && <ThemeToggle />} />
			{!isHome && <SiteVersion />}
		</>
	);
}
