import type { ElementBounds } from "./ElementBounds";
import { secondsBetween } from "./eventTime";
import type { InputContext, InputSource } from "./InputSource";
import { startsInOverlay } from "./overlay";

// Below this travel speed, as a fraction of the maximum, travel counts as come to rest.
const restingTravel = 0.02;

enum TouchMode {
	Guide = "guide",
	Hold = "hold",
	Drive = "drive",
}

interface Finger {
	id: number;
	x: number;
	y: number;
}

interface SingleTouch {
	mode: TouchMode.Guide | TouchMode.Hold;
	first: Finger;
	startX: number;
	startY: number;
	startTime: number;
}

interface SecondFinger extends Finger {
	// The height of the two fingers' midpoint when this one landed.
	originY: number;
	drag: number;
}

interface DriveTouch {
	mode: TouchMode.Drive;
	first: Finger;
	// Null once one of the two has lifted.
	second: SecondFinger | null;
}

type ActiveTouch = SingleTouch | DriveTouch;

// Touch guides the spark by relative drag, so a finger never hides it. Holding still is a pause; a quick tap sends a
// pulse. A touch that begins once travel has come to rest holds the traveller still until the finger moves, so a tap
// or a second finger landing does not nudge it on first. Two fingers are a brake: drawing them down backs up along the
// trail and drawing them up moves forward, as the mouse brake does. Once two fingers are down, the gesture keeps
// braking until every finger lifts, so the last finger up does not set the traveller off again.
export class TouchInput implements InputSource {
	private readonly _context: InputContext;
	private _element: HTMLElement | null = null;
	private _bounds: ElementBounds | null = null;
	private _touch: ActiveTouch | null = null;

	constructor(context: InputContext) {
		this._context = context;
	}

	get engaged(): boolean {
		return this._touch !== null;
	}

	get braking(): boolean {
		return this._touch !== null && this._touch.mode !== TouchMode.Guide;
	}

	get brakeDrag(): number | null {
		const touch = this._touch;
		if (!touch || touch.mode === TouchMode.Guide)
			return null;
		return touch.mode === TouchMode.Drive ? touch.second?.drag ?? 0 : 0;
	}

	attach(element: HTMLElement, bounds: ElementBounds): void {
		this._element = element;
		this._bounds = bounds;
		element.addEventListener("pointerdown", this.handleDown);
		element.addEventListener("pointermove", this.handleMove);
		element.addEventListener("pointerup", this.handleUp);
		element.addEventListener("pointercancel", this.handleCancel);
		window.addEventListener("blur", this.handleLeave);
		document.addEventListener("visibilitychange", this.handleLeave);
	}

	detach(): void {
		const element = this._element;
		element?.removeEventListener("pointerdown", this.handleDown);
		element?.removeEventListener("pointermove", this.handleMove);
		element?.removeEventListener("pointerup", this.handleUp);
		element?.removeEventListener("pointercancel", this.handleCancel);
		window.removeEventListener("blur", this.handleLeave);
		document.removeEventListener("visibilitychange", this.handleLeave);
		this._element = null;
		this._bounds = null;
		this._touch = null;
	}

	update(): void {}

	// A primary touch begins only when no finger is down, so a touch still held then is one whose end never arrived.
	private readonly handleDown = (event: PointerEvent): void => {
		if (event.pointerType !== "touch")
			return;

		if (event.isPrimary)
			this._touch = null;
		if (startsInOverlay(event))
			return;

		const touch = this._touch;
		if (touch) {
			if (touch.mode !== TouchMode.Drive || !touch.second)
				this._touch = startDrive(touch.first, { id: event.pointerId, x: event.clientX, y: event.clientY });
			return;
		}

		const { simulation, getConfig } = this._context;
		const atRest = !simulation.movement.isMoving && Math.abs(simulation.travel.speed) < restingTravel * getConfig().travel.maxSpeed;
		this._touch = {
			mode: atRest ? TouchMode.Hold : TouchMode.Guide,
			first: { id: event.pointerId, x: event.clientX, y: event.clientY },
			startX: event.clientX,
			startY: event.clientY,
			startTime: event.timeStamp,
		};
	};

	private readonly handleMove = (event: PointerEvent): void => {
		const touch = this._touch;
		const finger = touch ? fingerOf(touch, event.pointerId) : null;
		if (!touch || !finger || !this._bounds)
			return;

		const rect = this._bounds.rect;
		const scale = Math.min(rect.width, rect.height);
		if (scale === 0)
			return;

		const sensitivity = this._context.getConfig().input.touchSensitivity;
		const dx = ((event.clientX - finger.x) / scale) * 2 * sensitivity;
		const dy = ((finger.y - event.clientY) / scale) * 2 * sensitivity;
		finger.x = event.clientX;
		finger.y = event.clientY;

		if (touch.mode === TouchMode.Drive) {
			if (touch.second)
				touch.second.drag = ((midpointY(touch.first, touch.second) - touch.second.originY) / rect.height) * 2 * sensitivity;
			return;
		}

		if (touch.mode === TouchMode.Hold)
			touch.mode = this.chooseMode(touch);
		if (touch.mode === TouchMode.Guide)
			this._context.simulation.pointer.moveBy(dx, dy);
	};

	private readonly handleUp = (event: PointerEvent): void => {
		const touch = this._touch;
		if (!touch || !fingerOf(touch, event.pointerId))
			return;

		if (touch.mode !== TouchMode.Drive) {
			const settings = this._context.getConfig().input;
			const distance = Math.hypot(event.clientX - touch.startX, event.clientY - touch.startY);
			const duration = secondsBetween(touch.startTime, event.timeStamp);
			if (distance <= settings.tapMaxDistance && duration <= settings.tapMaxDuration)
				this._context.press();
		}
		this.lift(touch, event.pointerId);
	};

	private readonly handleCancel = (event: PointerEvent): void => {
		const touch = this._touch;
		if (touch && fingerOf(touch, event.pointerId))
			this.lift(touch, event.pointerId);
	};

	// Switching apps or tabs can swallow the pointercancel, which would leave the touch held and braking until the next
	// touch begins.
	private readonly handleLeave = (): void => {
		this._touch = null;
	};

	// One finger lifted from two keeps the brake on with no drag, so the traveller stops until the last finger lifts.
	private lift(touch: ActiveTouch, id: number): void {
		if (touch.mode !== TouchMode.Drive || !touch.second) {
			this._touch = null;
			return;
		}

		if (touch.first.id === id)
			touch.first = touch.second;
		touch.second = null;
	}

	// The finger must move as far as a tap allows before the hold lets go into guiding.
	private chooseMode(touch: SingleTouch): SingleTouch["mode"] {
		const moved = Math.hypot(touch.first.x - touch.startX, touch.first.y - touch.startY);
		return moved <= this._context.getConfig().input.tapMaxDistance ? TouchMode.Hold : TouchMode.Guide;
	}
}

function fingerOf(touch: ActiveTouch, id: number): Finger | null {
	if (touch.first.id === id)
		return touch.first;
	return touch.mode === TouchMode.Drive && touch.second?.id === id ? touch.second : null;
}

function startDrive(first: Finger, second: Finger): DriveTouch {
	return { mode: TouchMode.Drive, first, second: { ...second, originY: midpointY(first, second), drag: 0 } };
}

function midpointY(first: Finger, second: Finger): number {
	return (first.y + second.y) / 2;
}
