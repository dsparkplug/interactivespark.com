import type { Plugin, ResolvedConfig } from "vite";
import { defaultPreviewImage, indexedPages, notFoundPage, pageUrl } from "../src/content/pageMeta.ts";
import type { IndexedPageMeta, PageMeta } from "../src/types/PageMeta.ts";
import { lastModified } from "./pageSources.ts";
import { buildPrerenderer } from "./prerender.ts";

// Marks the forest's preload links, which only the home page keeps, since only it runs the forest.
export const forestPreloadAttribute = "data-forest";
const forestPreload = new RegExp(`[ \t]*<link [^>]*${forestPreloadAttribute}[^>]*>\n?`, "g");

const htmlEscapes: Record<string, string> = { "&": "&amp;", "\"": "&quot;", "<": "&lt;", ">": "&gt;" };

function escapeHtml(text: string): string {
	return text.replace(/[&"<>]/g, (character) => htmlEscapes[character] ?? character);
}

function replaceOnce(html: string, pattern: RegExp, value: string): string {
	if (!pattern.test(html))
		throw new Error(`index.html has no match for ${pattern.source}, so the page metadata cannot be written.`);

	return html.replace(pattern, (_match, before: string, after: string) => `${before}${escapeHtml(value)}${after}`);
}

function writeTitleAndDescription(html: string, page: PageMeta): string {
	let result = replaceOnce(html, /(<title>)[^<]*(<\/title>)/, page.title);
	result = replaceOnce(result, /(<meta name="description" content=")[^"]*(")/, page.description);
	result = replaceOnce(result, /(<meta property="og:title" content=")[^"]*(")/, page.title);
	return replaceOnce(result, /(<meta property="og:description" content=")[^"]*(")/, page.description);
}

export function renderPageHtml(html: string, page: IndexedPageMeta): string {
	const url = pageUrl(page.path);
	let result = page.path === "/" ? html : html.replace(forestPreload, "");
	result = writeTitleAndDescription(result, page);
	const image = page.previewImage ?? defaultPreviewImage;
	result = replaceOnce(result, /(<meta property="og:image" content=")[^"]*(")/, pageUrl(image.path));
	result = replaceOnce(result, /(<meta property="og:image:alt" content=")[^"]*(")/, image.alt);
	result = replaceOnce(result, /(<link rel="canonical" href=")[^"]*(")/, url);
	return replaceOnce(result, /(<meta property="og:url" content=")[^"]*(")/, url);
}

const canonicalLink = /[ \t]*<link rel="canonical" [^>]*>\n?/;
const ogUrl = /[ \t]*<meta property="og:url" [^>]*>\n?/;

// An unknown path has no address of its own, so the page asks not to be indexed and names none.
export function renderNotFoundHtml(html: string): string {
	if (!canonicalLink.test(html) || !ogUrl.test(html))
		throw new Error("index.html has no canonical link or og:url, so the not-found page cannot be written.");

	let result = writeTitleAndDescription(html.replace(forestPreload, ""), notFoundPage);
	result = replaceOnce(result, /(<meta name="robots" content=")[^"]*(")/, "noindex");
	return result.replace(canonicalLink, "").replace(ogUrl, "");
}

const structuredDataBlock = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;

// A "</script>" inside the data would end the block early, so every "<" is written as its JSON escape.
export function insertStructuredData(html: string, json: string): string {
	if (!structuredDataBlock.test(html))
		throw new Error("index.html has no JSON-LD block, so the page's structured data cannot be written.");

	const safe = json.replace(/</g, "\\u003c");
	return html.replace(structuredDataBlock, () => `<script type="application/ld+json">${safe}</script>`);
}

const emptyRoot = '<div id="root"></div>';

export function insertPage(html: string, markup: string): string {
	if (!html.includes(emptyRoot))
		throw new Error(`index.html has no ${emptyRoot}, so the prerendered page cannot be written into it.`);

	return html.replace(emptyRoot, () => `<div id="root">${markup}</div>`);
}

type LastModified = (page: IndexedPageMeta) => string | undefined;

export function renderSitemap(pages: IndexedPageMeta[], lastModifiedOn: LastModified = () => undefined): string {
	const urls = pages.map((page) => {
		const date = lastModifiedOn(page);
		const lastmod = date ? `<lastmod>${date}</lastmod>` : "";
		return `\t<url><loc>${escapeHtml(pageUrl(page.path))}</loc>${lastmod}</url>`;
	});
	return [
		"<?xml version=\"1.0\" encoding=\"UTF-8\"?>",
		"<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">",
		...urls,
		"</urlset>",
		"",
	].join("\n");
}

function pageFileName(path: string): string {
	return path === "/" ? "index.html" : `${path.slice(1)}.html`;
}

// Any path the routes do not know renders the not-found page.
const notFoundPath = "/404";

// Link previews and crawlers that do not run scripts read only the HTML, so each page gets its own copy of index.html
// with its title, description, canonical address and the page itself, rendered in Node. Cloudflare Pages serves
// about.html at /about. A top-level 404.html also turns off Pages' single-page fallback, so an unknown path is answered
// with status 404 rather than the home page.
export function sitePages(): Plugin {
	let config: ResolvedConfig | undefined;
	return {
		name: "site-pages",
		apply: (_config, { command, isSsrBuild }) => command === "build" && !isSsrBuild,
		enforce: "post",
		configResolved(resolved) {
			config = resolved;
		},
		async generateBundle(_options, bundle) {
			const index = bundle["index.html"];
			if (index?.type !== "asset" || typeof index.source !== "string" || !config)
				throw new Error("The built index.html is missing, so the page copies cannot be written.");

			const html = index.source;
			const { renderRoute, structuredDataFor } = await buildPrerenderer(config);
			for (const page of indexedPages) {
				const fileName = pageFileName(page.path);
				const withMeta = insertStructuredData(renderPageHtml(html, page), structuredDataFor(page.path));
				const source = insertPage(withMeta, await renderRoute(page.path));
				if (fileName === "index.html")
					index.source = source;
				else
					this.emitFile({ type: "asset", fileName, source });
			}
			const notFound = insertPage(renderNotFoundHtml(html), await renderRoute(notFoundPath));
			this.emitFile({ type: "asset", fileName: "404.html", source: notFound });
			const { root } = config;
			const sitemap = renderSitemap(indexedPages, (page) => lastModified(page.path, root));
			this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap });
		},
	};
}
