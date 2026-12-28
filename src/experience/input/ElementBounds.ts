// Pointer moves arrive about once a frame, and reading an element's bounds forces a layout whenever the page has
// just changed, so the bounds are read once and read again only after the element is resized or the page scrolls.
export class ElementBounds {
	private readonly _element: HTMLElement;
	private readonly _observer: ResizeObserver | null;
	private _rect: DOMRect | null = null;

	constructor(element: HTMLElement) {
		this._element = element;
		this._observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(this.invalidate);
		this._observer?.observe(element);
		window.addEventListener("resize", this.invalidate);
		window.addEventListener("scroll", this.invalidate, true);
	}

	get rect(): DOMRect {
		this._rect ??= this._element.getBoundingClientRect();
		return this._rect;
	}

	dispose(): void {
		this._observer?.disconnect();
		window.removeEventListener("resize", this.invalidate);
		window.removeEventListener("scroll", this.invalidate, true);
	}

	private readonly invalidate = (): void => {
		this._rect = null;
	};
}
