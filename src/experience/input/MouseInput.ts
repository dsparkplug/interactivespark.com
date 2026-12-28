import type { ElementBounds } from "./ElementBounds";
import { secondsBetween } from "./eventTime";
import type { InputContext, InputSource } from "./InputSource";
import { startsInOverlay } from "./overlay";

interface Press {
	id: number;
	startTime: number;
}

// Mouse and pen guide the spark absolutely: it heads for the point under the cursor. Holding the primary button
// brakes, and a short click sends a pulse when it is released. Leaving the window lets the traveller coast to a stop.
export class MouseInput implements InputSource {
	readonly engaged = false;
	readonly brakeDrag = null;
	private readonly _context: InputContext;
	private _element: HTMLElement | null = null;
	private _bounds: ElementBounds | null = null;
	private _press: Press | null = null;

	constructor(context: InputContext) {
		this._context = context;
	}

	get braking(): boolean {
		return this._press !== null;
	}

	attach(element: HTMLElement, bounds: ElementBounds): void {
		this._element = element;
		this._bounds = bounds;
		element.addEventListener("pointermove", this.handleMove);
		element.addEventListener("pointerdown", this.handleDown);
		element.addEventListener("pointerup", this.handleUp);
		element.addEventListener("pointercancel", this.handleCancel);
		element.addEventListener("pointerleave", this.handleLeave);
		window.addEventListener("blur", this.handleBlur);
	}

	detach(): void {
		const element = this._element;
		element?.removeEventListener("pointermove", this.handleMove);
		element?.removeEventListener("pointerdown", this.handleDown);
		element?.removeEventListener("pointerup", this.handleUp);
		element?.removeEventListener("pointercancel", this.handleCancel);
		element?.removeEventListener("pointerleave", this.handleLeave);
		window.removeEventListener("blur", this.handleBlur);
		this._element = null;
		this._bounds = null;
		this._press = null;
	}

	update(): void {}

	private readonly handleMove = (event: PointerEvent): void => {
		if (event.pointerType === "touch" || !this._bounds)
			return;

		const rect = this._bounds.rect;
		if (rect.width === 0 || rect.height === 0)
			return;

		const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		const y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
		this._context.simulation.pointer.setPosition(x, y);
	};

	private readonly handleDown = (event: PointerEvent): void => {
		if (event.pointerType === "touch" || event.button !== 0 || startsInOverlay(event))
			return;

		this.handleMove(event);
		this._press = { id: event.pointerId, startTime: event.timeStamp };
		// Capture keeps the release arriving here when the visitor drags off the canvas while braking.
		try {
			this._element?.setPointerCapture(event.pointerId);
		} catch { /* a synthetic event has no active pointer to capture */ }
	};

	private readonly handleUp = (event: PointerEvent): void => {
		const press = this._press;
		if (!press || event.pointerId !== press.id)
			return;

		this._press = null;
		if (secondsBetween(press.startTime, event.timeStamp) < this._context.getConfig().input.clickMaxDuration)
			this._context.press();
	};

	private readonly handleCancel = (event: PointerEvent): void => {
		if (this._press && event.pointerId === this._press.id)
			this._press = null;
	};

	private readonly handleLeave = (event: PointerEvent): void => {
		if (event.pointerType === "touch")
			return;

		this._press = null;
		this._context.simulation.pointer.leave();
	};

	private readonly handleBlur = (): void => {
		this._press = null;
		this._context.simulation.pointer.leave();
	};
}
