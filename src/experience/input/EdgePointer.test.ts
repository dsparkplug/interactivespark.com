// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultConfig } from "../../test/configs";
import { EdgePointer, edgePointerOpacity } from "./EdgePointer";
import { ElementBounds } from "./ElementBounds";

function move(target: Element, clientX: number, clientY: number, pointerType = "mouse"): void {
	target.dispatchEvent(new PointerEvent("pointermove", { pointerId: 1, pointerType, clientX, clientY, bubbles: true }));
}

let element: HTMLElement;
let bounds: ElementBounds;
let edgePointer: EdgePointer;

beforeEach(() => {
	element = document.createElement("div");
	vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 800, 600));
	bounds = new ElementBounds(element);
	edgePointer = new EdgePointer(() => defaultConfig, "edge");
	edgePointer.attach(element, bounds);
});

afterEach(() => {
	edgePointer.detach();
	bounds.dispose();
});

describe("edgePointerOpacity", () => {
	it("is fully shown at the edge, fades out by the distance and is off when the distance is 0", () => {
		expect(edgePointerOpacity(0, 100)).toBe(1);
		expect(edgePointerOpacity(75, 100)).toBeGreaterThan(0);
		expect(edgePointerOpacity(75, 100)).toBeLessThan(1);
		expect(edgePointerOpacity(100, 100)).toBe(0);
		expect(edgePointerOpacity(0, 0)).toBe(0);
	});
});

describe("EdgePointer", () => {
	it("marks the cursor near an edge of the forest", () => {
		move(element, 790, 300);

		const half = defaultConfig.input.edgePointerSize / 2;
		expect(Number(edgePointer.marker.style.opacity)).toBe(1);
		expect(edgePointer.marker.style.transform).toBe(`translate(${790 - half}px, ${300 - half}px)`);
	});

	it("hides when a captured pointer moves outside the forest", () => {
		move(element, 5, 300);
		const shown = Number(edgePointer.marker.style.opacity);

		move(element, -20, 300);

		expect(shown).toBe(1);
		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("hides when the window loses focus", () => {
		move(element, 5, 300);
		const shown = Number(edgePointer.marker.style.opacity);

		window.dispatchEvent(new Event("blur"));

		expect(shown).toBe(1);
		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("stays hidden away from the edges", () => {
		move(element, 400, 200);

		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("marks the cursor further up from the bottom edge, where the buttons are", () => {
		const { edgePointerDistance, edgePointerBottomDistance } = defaultConfig.input;
		const aboveBottom = edgePointerBottomDistance / 2;
		expect(aboveBottom).toBeGreaterThan(edgePointerDistance);

		move(element, 400, 600 - aboveBottom);

		expect(Number(edgePointer.marker.style.opacity)).toBe(1);
	});

	it("fades out by the bottom distance", () => {
		move(element, 400, 600 - defaultConfig.input.edgePointerBottomDistance);

		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("hides when the pointer leaves the forest", () => {
		move(element, 5, 300);
		const shown = Number(edgePointer.marker.style.opacity);

		element.dispatchEvent(new PointerEvent("pointerleave", { pointerId: 1, pointerType: "mouse" }));

		expect(shown).toBe(1);
		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("ignores touch, which has no cursor to lose", () => {
		move(element, 5, 300, "touch");

		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("hides over interface laid on the forest, where the normal cursor shows", () => {
		const overlay = document.createElement("div");
		overlay.setAttribute("data-overlay", "");
		element.append(overlay);

		move(overlay, 5, 300);

		expect(Number(edgePointer.marker.style.opacity)).toBe(0);
	});

	it("removes its marker when detached", () => {
		edgePointer.detach();

		expect(element.contains(edgePointer.marker)).toBe(false);
	});
});
