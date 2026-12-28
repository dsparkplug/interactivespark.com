import { useEffect } from "react";
import { indexedRobots, pageUrl } from "@/content/pageMeta";
import type { PageMeta } from "@/types/PageMeta";

function headElement<K extends "link" | "meta">(tag: K, selector: string): HTMLElementTagNameMap[K] {
	const existing = document.head.querySelector<HTMLElementTagNameMap[K]>(selector);
	if (existing)
		return existing;

	const created = document.createElement(tag);
	document.head.append(created);
	return created;
}

function setRobots(content: string): void {
	const robots = headElement("meta", 'meta[name="robots"]');
	robots.name = "robots";
	robots.content = content;
}

function markUnindexed(): void {
	setRobots("noindex");
	for (const canonical of document.head.querySelectorAll('link[rel="canonical"]'))
		canonical.remove();
}

function markIndexed(path: string): void {
	setRobots(indexedRobots);
	const canonical = headElement("link", 'link[rel="canonical"]');
	canonical.rel = "canonical";
	canonical.href = pageUrl(path);
}

// The build writes each page's metadata into its own HTML, and the not-found page's into 404.html. This keeps the head
// right after in-app navigation, which can move between a listed page and an unlisted one without a reload.
export function usePageMeta(page: PageMeta): void {
	useEffect(() => {
		document.title = page.title;
		document.querySelector('meta[name="description"]')?.setAttribute("content", page.description);
		if (page.path === undefined)
			markUnindexed();
		else
			markIndexed(page.path);
	}, [page]);
}
