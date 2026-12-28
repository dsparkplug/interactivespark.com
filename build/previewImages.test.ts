import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultPreviewImage, indexedPages } from "../src/content/pageMeta.ts";

describe("link preview images", () => {
	it.each(indexedPages)("serves the preview image of $path from public/", (page) => {
		const image = page.previewImage ?? defaultPreviewImage;

		expect(existsSync(new URL(`../public${image.path}`, import.meta.url))).toBe(true);
	});
});
