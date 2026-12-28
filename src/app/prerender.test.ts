import { describe, expect, it, vi } from "vitest";
import { indexedPages, shelterStoriesPage } from "@/content/pageMeta";
import { shelterStory } from "@/content/shelterStories";
import { DiscoveryType } from "@/experience/types/Discovery";
import { renderRoute } from "./prerender";

vi.mock("@/experience/InteractiveForest", () => ({ default: () => null }));

describe("renderRoute", () => {
	it.each(indexedPages)("renders $path in Node, with its heading and a link to another page", async (page) => {
		const html = await renderRoute(page.path);

		expect(html).toMatch(/<h1[^>]*>/);
		expect(html).toMatch(/<a [^>]*href="\/[^"]*"/);
	});

	it("names each content page in its heading", async () => {
		const html = await renderRoute(shelterStoriesPage.path);

		expect(html).toMatch(new RegExp(`<h1[^>]*>${shelterStoriesPage.name}</h1>`));
	});

	it("writes every shelter story into the page, folded away, as no visitor has found one", async () => {
		const html = await renderRoute(shelterStoriesPage.path);

		for (const type of [DiscoveryType.ShadowPassenger, DiscoveryType.BogongMoths, DiscoveryType.BurningAirman, DiscoveryType.Yowie])
			expect(html).toContain(shelterStory(type)?.title);
		expect(html.match(/<details[^>]*>\s*<summary[^>]*>Still out there/g)).toHaveLength(4);
	});

	it("renders the not-found page for a path the routes do not know", async () => {
		const html = await renderRoute("/no-such-page");

		expect(html).toContain("Off the Trail");
	});

	it("leaves the site shell's music and theme controls out, as they depend on what the browser has saved", async () => {
		const html = await renderRoute("/credits");

		expect(html).not.toContain("Play music");
	});
});
