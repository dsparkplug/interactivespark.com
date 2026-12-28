import { describe, expect, it } from "vitest";
import type { JsonLd } from "@/types/StructuredData";
import { forestLife } from "./forestLife";
import { aboutPage, forestLifePage, homePage, indexedPages, pageUrl } from "./pageMeta";
import { structuredData } from "./structuredData";

function node(page: typeof homePage, type: string): JsonLd {
	const graph = structuredData(page)["@graph"] as JsonLd[];
	const found = graph.find((item) => item["@type"] === type);
	if (!found)
		throw new Error(`${page.path} has no ${type}.`);
	return found;
}

describe("structuredData", () => {
	it.each(indexedPages)("names the site and its author on $path", (page) => {
		expect(node(page, "WebSite")).toMatchObject({ name: "Interactive Spark", url: pageUrl("/") });
		expect(node(page, "Person")).toMatchObject({ name: "Dave Sparks", url: pageUrl(aboutPage.path) });
	});

	it("describes the forest as a free application that runs in the browser", () => {
		expect(node(homePage, "WebApplication")).toMatchObject({ isAccessibleForFree: true, operatingSystem: "Any" });
	});

	it("gives a content page the breadcrumb trail its page shows", () => {
		const breadcrumb = node(forestLifePage, "CollectionPage")["breadcrumb"];

		expect(breadcrumb).toMatchObject({
			itemListElement: [
				{ position: 1, name: "Forest", item: pageUrl("/") },
				{ position: 2, name: "About", item: pageUrl("/about") },
				{ position: 3, name: "Forest Life", item: pageUrl("/forest-life") },
			],
		});
	});

	it("makes the about page the author's profile", () => {
		expect(node(aboutPage, "ProfilePage")["mainEntity"]).toEqual({ "@id": node(aboutPage, "Person")["@id"] });
	});

	it("credits every Forest Life photo with its licence, or with the author's copyright for the author's own", () => {
		const images = node(forestLifePage, "CollectionPage")["image"] as JsonLd[];

		expect(images).toHaveLength(forestLife.length);
		for (const image of images) {
			expect(image["contentUrl"]).toMatch(/^https:\/\/interactivespark\.com\/.+/);
			if ("license" in image)
				expect(image["license"]).toContain("creativecommons.org");
			else
				expect(image["copyrightNotice"]).toBe("© 2026 Dave Sparks");
		}
	});
});
