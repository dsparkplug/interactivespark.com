import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { aboutPage, defaultPreviewImage, forestLifePage, homePage, indexedPages, indexedRobots } from "../src/content/pageMeta.ts";
import { insertPage, insertStructuredData, renderNotFoundHtml, renderPageHtml, renderSitemap } from "./sitePages.ts";

const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");

describe("renderPageHtml", () => {
	it("writes the page's title, description and address into the head", () => {
		const html = renderPageHtml(indexHtml, aboutPage);

		expect(html).toContain(`<title>${aboutPage.title}</title>`);
		expect(html).toContain(`<meta name="description" content="${aboutPage.description}" />`);
		expect(html).toContain('<link rel="canonical" href="https://interactivespark.com/about" />');
		expect(html).toContain(`<meta property="og:title" content="${aboutPage.title}" />`);
		expect(html).toContain('<meta property="og:url" content="https://interactivespark.com/about" />');
	});

	it("gives a page its own link preview image, or the forest's when it has none", () => {
		const forestLife = renderPageHtml(indexHtml, forestLifePage);
		const about = renderPageHtml(indexHtml, aboutPage);

		expect(forestLife).toContain('<meta property="og:image" content="https://interactivespark.com/og-forest-life.jpg" />');
		expect(forestLife).toContain(`<meta property="og:image:alt" content="${forestLifePage.previewImage?.alt}" />`);
		expect(about).toContain(`<meta property="og:image" content="https://interactivespark.com${defaultPreviewImage.path}" />`);
	});

	it("lets search engines show a listed page's images large", () => {
		expect(indexHtml).toContain(`<meta name="robots" content="${indexedRobots}" />`);
	});

	it("leaves index.html unchanged for the home page", () => {
		expect(renderPageHtml(indexHtml, homePage)).toBe(indexHtml);
	});

	it("drops the forest's preloads from every page but the home page", () => {
		const preload = '<link rel="modulepreload" crossorigin href="/assets/three.js" data-forest>';
		const html = indexHtml.replace("</head>", `	${preload}
</head>`);

		expect(renderPageHtml(html, aboutPage)).not.toContain("data-forest");
		expect(renderPageHtml(html, homePage)).toContain(preload);
	});

	it("escapes quotes and ampersands in the metadata", () => {
		const html = renderPageHtml(indexHtml, { ...aboutPage, description: "Trees \"&\" trails" });

		expect(html).toContain('<meta name="description" content="Trees &quot;&amp;&quot; trails" />');
	});

	it("fails the build when index.html loses a tag it fills in", () => {
		const html = indexHtml.replace(/<link rel="canonical"[^>]*>/, "");

		expect(() => renderPageHtml(html, aboutPage)).toThrow(/canonical/);
	});
});

describe("renderNotFoundHtml", () => {
	it("names the not-found page and asks search engines not to index it", () => {
		const html = renderNotFoundHtml(indexHtml);

		expect(html).toContain("<title>Off the Trail | Interactive Spark</title>");
		expect(html).toContain('<meta name="robots" content="noindex" />');
		expect(html.match(/name="robots"/g)).toHaveLength(1);
	});

	it("gives the not-found page no address of its own", () => {
		const html = renderNotFoundHtml(indexHtml);

		expect(html).not.toContain('rel="canonical"');
		expect(html).not.toContain("og:url");
	});

	it("drops the forest's preloads", () => {
		const html = indexHtml.replace("</head>", `	<link rel="modulepreload" href="/assets/three.js" data-forest>
</head>`);

		expect(renderNotFoundHtml(html)).not.toContain("data-forest");
	});

	it("fails the build when index.html loses its canonical link", () => {
		const html = indexHtml.replace(/<link rel="canonical"[^>]*>/, "");

		expect(() => renderNotFoundHtml(html)).toThrow(/canonical/);
	});
});

describe("insertPage", () => {
	it("writes the prerendered page into the empty root", () => {
		const html = insertPage(indexHtml, "<main><h1>About</h1></main>");

		expect(html).toContain('<div id="root"><main><h1>About</h1></main></div>');
	});

	it("keeps dollar signs in the page as they are", () => {
		const html = insertPage(indexHtml, "<p>$& and $1</p>");

		expect(html).toContain("<p>$& and $1</p>");
	});

	it("fails the build when index.html loses its empty root", () => {
		const html = indexHtml.replace('<div id="root"></div>', '<div id="app"></div>');

		expect(() => insertPage(html, "<main></main>")).toThrow(/root/);
	});
});

describe("renderSitemap", () => {
	it("lists the full address of every indexed page", () => {
		const sitemap = renderSitemap(indexedPages);

		expect(sitemap).toContain("<loc>https://interactivespark.com/</loc>");
		expect(sitemap).toContain("<loc>https://interactivespark.com/privacy</loc>");
		expect(sitemap.match(/<url>/g)).toHaveLength(indexedPages.length);
	});

	it("gives each page the date it last changed, when there is one", () => {
		const sitemap = renderSitemap([homePage, aboutPage], (page) => (page === aboutPage ? "2026-12-01" : undefined));

		expect(sitemap).toContain("<loc>https://interactivespark.com/about</loc><lastmod>2026-12-01</lastmod>");
		expect(sitemap).toContain("<loc>https://interactivespark.com/</loc></url>");
	});
});

describe("insertStructuredData", () => {
	it("replaces the JSON-LD block with the page's own", () => {
		const html = insertStructuredData(indexHtml, '{"@type":"WebPage"}');

		expect(html).toContain('<script type="application/ld+json">{"@type":"WebPage"}</script>');
		expect(html.match(/application\/ld\+json/g)).toHaveLength(1);
	});

	it("escapes text that would end the script block early", () => {
		const escapedLessThan = `${String.fromCharCode(92)}u003c`;

		const html = insertStructuredData(indexHtml, '{"name":"</script><b>"}');

		expect(html).toContain(`{"name":"${escapedLessThan}/script>${escapedLessThan}b>"}</script>`);
	});

	it("fails the build when index.html loses its JSON-LD block", () => {
		const html = indexHtml.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, "");

		expect(() => insertStructuredData(html, "{}")).toThrow(/JSON-LD/);
	});
});
