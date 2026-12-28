import { execFileSync } from "node:child_process";

// The files whose changes change what each page says, so the sitemap can tell search engines when a page last changed.
// The forest itself is the home page's content.
export const pageSources: Record<string, readonly string[]> = {
	"/": ["src/pages/HomePage.tsx", "src/pages/HomeOverlay.tsx", "src/experience"],
	"/about": ["src/pages/AboutPage.tsx"],
	"/forest-life": ["src/pages/ForestLifePage.tsx", "src/content/forestLife.ts", "src/assets/forest-life"],
	"/bus-shelter-stories": ["src/pages/ShelterStoriesPage.tsx", "src/content/shelterStories.ts"],
	"/credits": ["src/pages/CreditsPage.tsx", "src/content/credits.ts", "src/music/playlist.json"],
	"/privacy": ["src/pages/PrivacyPage.tsx"],
	"/contact": ["src/pages/ContactPage.tsx"],
	"/accessibility": ["src/pages/AccessibilityPage.tsx"],
};

// The date of the last commit that touched the page's files, or nothing when git cannot say, such as outside a checkout.
export function lastModified(path: string, root: string): string | undefined {
	const files = pageSources[path];
	if (!files)
		return undefined;

	try {
		const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", ...files], { cwd: root, encoding: "utf8" }).trim();
		return date || undefined;
	} catch {
		return undefined;
	}
}
