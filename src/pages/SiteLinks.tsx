import type { ReactNode } from "react";
import { Link } from "react-router";
import { aboutPage, contactPage, forestLifePage, homePage } from "@/content/pageMeta";
import type { IndexedPageMeta } from "@/types/PageMeta";
import content from "./ContentPage.module.css";

const links: readonly { page: IndexedPageMeta; label: string }[] = [
	{ page: aboutPage, label: "About this site" },
	{ page: forestLifePage, label: forestLifePage.name },
	{ page: contactPage, label: contactPage.name },
	{ page: homePage, label: "Back to the forest" },
];

interface SiteLinksProps {
	current: IndexedPageMeta;
}

// Every text page ends with the same few links, leaving out the page itself.
export function SiteLinks({ current }: SiteLinksProps): ReactNode {
	return (
		<nav className={content.links} aria-label="More about the site">
			{links.filter(({ page }) => page !== current).map(({ page, label }) => (
				<Link key={page.path} to={page.path}>{label}</Link>
			))}
		</nav>
	);
}
