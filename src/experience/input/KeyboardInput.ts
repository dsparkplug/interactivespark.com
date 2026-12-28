import type { ScreenPoint } from "../types/ScreenPoint";
import { secondsBetween } from "./eventTime";
import type { InputContext, InputSource } from "./InputSource";
import { startsInOverlay } from "./overlay";

const directions = new Map<string, ScreenPoint>([
	["ArrowLeft", { x: -1, y: 0 }],
	["ArrowRight", { x: 1, y: 0 }],
	["ArrowUp", { x: 0, y: 1 }],
	["ArrowDown", { x: 0, y: -1 }],
]);

const brakeKey = " ";
const pulseKey = "Enter";
const rideKey = "ArrowUp";
const stopKey = "ArrowDown";
const metaKey = "Meta";

function hasShortcutModifier(event: KeyboardEvent): boolean {
	return event.ctrlKey || event.metaKey || event.altKey;
}

// Arrow keys guide the spark while held. Holding Space brakes and tapping it sends a pulse, as the mouse button does;
// Enter sends a pulse. With easy movement on, the up arrow starts the ride, or carries it on past a discovery, and the
// down arrow or Space stops it. A key pressed with Ctrl, Alt or Meta is left to the browser, so shortcuts such as
// Alt+Left still work.
export class KeyboardInput implements InputSource {
	readonly brakeDrag = null;
	private readonly _context: InputContext;
	private readonly _held = new Set<string>();
	private _element: HTMLElement | null = null;
	private _brakeStart: number | null = null;

	constructor(context: InputContext) {
		this._context = context;
	}

	get engaged(): boolean {
		return this._held.size > 0;
	}

	get braking(): boolean {
		return this._brakeStart !== null;
	}

	attach(element: HTMLElement): void {
		this._element = element;
		element.addEventListener("keydown", this.handleDown);
		element.addEventListener("keyup", this.handleUp);
		element.addEventListener("blur", this.release);
	}

	detach(): void {
		this._element?.removeEventListener("keydown", this.handleDown);
		this._element?.removeEventListener("keyup", this.handleUp);
		this._element?.removeEventListener("blur", this.release);
		this._element = null;
		this.release();
	}

	update(dt: number): void {
		if (this._held.size === 0)
			return;

		let x = 0;
		let y = 0;
		for (const key of this._held) {
			const direction = directions.get(key);
			if (!direction)
				continue;

			x += direction.x;
			y += direction.y;
		}

		const step = this._context.getConfig().input.keyboardSpeed * dt;
		this._context.simulation.pointer.moveBy(x * step, y * step);
	}

	private readonly handleDown = (event: KeyboardEvent): void => {
		if (startsInOverlay(event) || hasShortcutModifier(event) || this.handleRideKey(event))
			return;

		if (directions.has(event.key)) {
			event.preventDefault();
			this._held.add(event.key);
		} else if (event.key === brakeKey) {
			event.preventDefault();
			if (!event.repeat)
				this._brakeStart = event.timeStamp;
		} else if (event.key === pulseKey && !event.repeat) {
			event.preventDefault();
			this._context.press();
		}
	};

	// Handles a key that starts or stops the easy-movement ride, and returns whether it did. Space stops a ride in place
	// of braking, and pulses as usual when there is no ride to stop.
	private handleRideKey(event: KeyboardEvent): boolean {
		if (!this._context.getConfig().accessibility.easyMovement)
			return false;

		const { ride } = this._context.simulation;
		if (event.key === rideKey)
			ride.start();
		else if (event.key === stopKey || (event.key === brakeKey && ride.active))
			ride.stop();
		else
			return false;
		event.preventDefault();
		return true;
	}

	private readonly handleUp = (event: KeyboardEvent): void => {
		// macOS sends no keyup for a key released while Meta is down, so anything still held may already be up.
		if (event.key === metaKey) {
			this.release();
			return;
		}

		this._held.delete(event.key);
		if (event.key !== brakeKey || this._brakeStart === null)
			return;

		const duration = secondsBetween(this._brakeStart, event.timeStamp);
		this._brakeStart = null;
		if (duration < this._context.getConfig().input.clickMaxDuration)
			this._context.press();
	};

	private readonly release = (): void => {
		this._held.clear();
		this._brakeStart = null;
	};
}
