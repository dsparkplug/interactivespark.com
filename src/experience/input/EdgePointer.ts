import type { ExperienceConfig } from "../config/schema";
import { smoothstep } from "../shared/smoothstep";
import type { ElementBounds } from "./ElementBounds";
import { startsInOverlay } from "./overlay";

const fullyShownShare = 0.5;

// How visible the marker is at a given distance in pixels from the nearest edge: fully shown close to the edge,
// fading out by the configured distance.
export function edgePointerOpacity(fromEdge: number, distance: number): number {
	if (distance <= 0)
		return 0;
	return 1 - smoothstep(distance * fullyShownShare, distance, fromEdge);
}

// The mouse cursor is hidden over the forest, and near the edges of the window the spark trails some way behind it,
// so a visitor can lose track of where the pointer is and slip out of the window or miss a button. Close to an edge a
// tiny spark marks the cursor itself. It is a plain element moved from pointer events, so it costs nothing in the frame loop.
// It shares the forest's bounds with the inputs, and attachInputs attaches it with them.
export class EdgePointer {
	readonly marker: HTMLSpanElement;
	private readonly _getConfig: () => ExperienceConfig;
	private _element: HTMLElement | null = null;
	private _bounds: ElementBounds | null = null;
	private _size = 0;
	private _colours = "";

	constructor(getConfig: () => ExperienceConfig, className: string) {
		this._getConfig = getConfig;
		this.marker = document.createElement("span");
		this.marker.className = className;
		this.marker.setAttribute("aria-hidden", "true");
		this.marker.style.opacity = "0";
	}

	attach(element: HTMLElement, bounds: ElementBounds): void {
		this._element = element;
		this._bounds = bounds;
		element.append(this.marker);
		element.addEventListener("pointermove", this.handleMove);
		element.addEventListener("pointerleave", this.hide);
		window.addEventListener("blur", this.hide);
	}

	detach(): void {
		this._element?.removeEventListener("pointermove", this.handleMove);
		this._element?.removeEventListener("pointerleave", this.hide);
		window.removeEventListener("blur", this.hide);
		this.marker.remove();
		this._element = null;
		this._bounds = null;
	}

	private readonly handleMove = (event: PointerEvent): void => {
		if (event.pointerType === "touch" || !this._bounds || startsInOverlay(event)) {
			this.hide();
			return;
		}

		const rect = this._bounds.rect;
		const x = event.clientX - rect.left;
		const y = event.clientY - rect.top;
		const fromBottom = rect.height - y;
		// A captured pointer keeps reporting outside the forest, where the marker would have nothing to mark.
		const fromSide = Math.min(x, y, rect.width - x);
		if (fromSide < 0 || fromBottom < 0) {
			this.hide();
			return;
		}

		// The bottom edge has a wider margin of its own, as the overlay's buttons sit above it.
		const settings = this._getConfig();
		const { edgePointerDistance, edgePointerBottomDistance } = settings.input;
		const opacity = Math.max(
			edgePointerOpacity(fromSide, edgePointerDistance),
			edgePointerOpacity(fromBottom, edgePointerBottomDistance),
		);
		this.marker.style.opacity = String(opacity);
		if (opacity === 0)
			return;

		this.applyLook(settings);
		this.marker.style.transform = `translate(${x - this._size / 2}px, ${y - this._size / 2}px)`;
	};

	private readonly hide = (): void => {
		this.marker.style.opacity = "0";
	};

	private applyLook(settings: ExperienceConfig): void {
		const size = settings.input.edgePointerSize;
		const colours = `${settings.spark.coreColour} ${settings.spark.haloColour}`;
		if (size !== this._size) {
			this._size = size;
			this.marker.style.width = `${size}px`;
			this.marker.style.height = `${size}px`;
		}
		if (colours !== this._colours) {
			this._colours = colours;
			this.marker.style.setProperty("--edge-pointer-core", settings.spark.coreColour);
			this.marker.style.setProperty("--edge-pointer-halo", settings.spark.haloColour);
		}
	}
}
