import { existsSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { describe, expect, it } from "vitest";
import { indexedPages } from "../src/content/pageMeta.ts";
import { lastModified, pageSources } from "./pageSources.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

describe("pageSources", () => {
	it.each(indexedPages)("lists the files behind $path", (page) => {
		expect(pageSources[page.path]?.length).toBeGreaterThan(0);
	});

	it("names only files and folders that exist", () => {
		for (const file of Object.values(pageSources).flat())
			expect(existsSync(new URL(`../${file}`, import.meta.url)), file).toBe(true);
	});
});

describe("lastModified", () => {
	it("gives the date of the last commit that touched a page's files", () => {
		expect(lastModified("/about", root)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
	});

	it("gives no date for a page with no files listed", () => {
		expect(lastModified("/nowhere", root)).toBeUndefined();
	});
});
