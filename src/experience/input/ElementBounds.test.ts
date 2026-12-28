// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { ElementBounds } from "./ElementBounds";

describe("ElementBounds", () => {
	it("reads the element's bounds once while nothing changes", () => {
		const element = document.createElement("section");
		const read = vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 300));
		const bounds = new ElementBounds(element);
		onTestFinished(() => bounds.dispose());

		void bounds.rect;
		void bounds.rect;

		expect(read).toHaveBeenCalledTimes(1);
	});

	it("reads the bounds again after the window is resized", () => {
		const element = document.createElement("section");
		const read = vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 400, 300));
		const bounds = new ElementBounds(element);
		onTestFinished(() => bounds.dispose());
		void bounds.rect;

		read.mockReturnValue(new DOMRect(0, 0, 800, 600));
		window.dispatchEvent(new Event("resize"));

		expect(bounds.rect.width).toBe(800);
	});
});
