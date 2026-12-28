// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { frame, runSimulation, runUntil } from "../../test/frames";
import { holdOnTrack, travelThenPause } from "../../test/guideSpark";
import { setVisibility } from "../../test/visibility";
import { applyInputs } from "../simulation/applyInputs";
import { Simulation } from "../simulation/Simulation";
import { attachInputs, createInputs } from "./attachInputs";
import { ElementBounds } from "./ElementBounds";
import type { InputContext, InputSource } from "./InputSource";
import { KeyboardInput } from "./KeyboardInput";
import { MouseInput } from "./MouseInput";
import { TouchInput } from "./TouchInput";

const config = withConfig(noPlants);
const millisecondsPerSecond = 1000;
const shortPress = config.input.clickMaxDuration * 0.5 * millisecondsPerSecond;
const longPress = config.input.clickMaxDuration * 2 * millisecondsPerSecond;

function stamped<T extends Event>(event: T, timeStamp: number): T {
	Object.defineProperty(event, "timeStamp", { value: timeStamp });
	return event;
}

function pointer(type: string, timeStamp = 0, button = 0): PointerEvent {
	return stamped(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", button, bubbles: true }), timeStamp);
}

interface TouchOptions {
	x: number;
	y: number;
	timeStamp?: number;
	pointerId?: number;
	primary?: boolean;
}

// A browser marks the first finger down as the primary pointer, so a single touch is primary unless said otherwise.
function touch(type: string, { x, y, timeStamp = 0, pointerId = 2, primary = true }: TouchOptions): PointerEvent {
	const init = { pointerId, isPrimary: primary, pointerType: "touch", clientX: x, clientY: y, bubbles: true };
	return stamped(new PointerEvent(type, init), timeStamp);
}

function key(type: string, value: string, timeStamp = 0, modifiers: KeyboardEventInit = {}): KeyboardEvent {
	return stamped(new KeyboardEvent(type, { key: value, cancelable: true, bubbles: true, ...modifiers }), timeStamp);
}

// A control inside interface laid over the forest, such as the tuning panel.
function overlayControl(): HTMLElement {
	const overlay = document.createElement("div");
	overlay.setAttribute("data-overlay", "");
	const control = document.createElement("button");
	overlay.append(control);
	element.append(overlay);
	return control;
}

let element: HTMLElement;
let bounds: ElementBounds;
let simulation: Simulation;
let context: InputContext;
let pulse: MockInstance<() => boolean>;
const attached: InputSource[] = [];

function attach<T extends InputSource>(input: T): T {
	input.attach(element, bounds);
	attached.push(input);
	return input;
}

beforeEach(() => {
	element = document.createElement("div");
	bounds = new ElementBounds(element);
	simulation = new Simulation(1, () => config);
	pulse = vi.spyOn(simulation, "triggerPulse");
	context = { simulation, getConfig: () => config, press: () => simulation.triggerPulse() };
});

afterEach(() => {
	for (const input of attached.splice(0))
		input.detach();
	bounds.dispose();
});

describe("attachInputs", () => {
	it("stops every input responding once its cleanup runs", () => {
		const inputs = createInputs(context);
		const cleanup = attachInputs(inputs, element);
		const { pointer: guide } = simulation;
		const before = { x: guide.x, y: guide.y };

		cleanup();
		element.dispatchEvent(key("keydown", "ArrowLeft", 1000));
		element.dispatchEvent(pointer("pointerdown", 1000));
		element.dispatchEvent(touch("pointerdown", { x: 100, y: 100, timeStamp: 1000 }));
		for (const input of inputs)
			input.update(1);

		expect(inputs.map((input) => input.engaged)).toEqual([false, false, false]);
		expect({ x: guide.x, y: guide.y }).toEqual(before);
	});
});

describe("MouseInput", () => {
	function cursorAt(x: number, y: number): PointerEvent {
		return new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, bubbles: true });
	}

	it("guides the spark to the cursor, from -1 to 1 across the forest with up as positive", () => {
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 50, 400, 200));
		attach(new MouseInput(context));

		element.dispatchEvent(cursorAt(200, 100));

		expect(simulation.pointer.x).toBeCloseTo(-0.5);
		expect(simulation.pointer.y).toBeCloseTo(0.5);
	});

	it("ignores the cursor while the forest has no size", () => {
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 300));
		attach(new MouseInput(context));
		const { x, y } = simulation.pointer;

		element.dispatchEvent(cursorAt(200, 100));

		expect(simulation.pointer.x).toBe(x);
		expect(simulation.pointer.y).toBe(y);
	});

	it("brakes while the primary button is held and sends no pulse after a long press", () => {
		const input = attach(new MouseInput(context));

		element.dispatchEvent(pointer("pointerdown", 1000));
		const held = input.braking;
		element.dispatchEvent(pointer("pointerup", 1000 + longPress));

		expect(held).toBe(true);
		expect(input.braking).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("drives the traveller forward from a stop when the primary button is held and the cursor drawn up", () => {
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 800, 600));
		const input = attach(new MouseInput(context));
		travelThenPause(simulation, 4, 4);
		const stopped = simulation.travel.distance;
		const press = new PointerEvent("pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 650, clientY: 330, bubbles: true });

		const drive = (seconds: number): void => runSimulation(simulation, seconds, () => applyInputs([input], simulation, frame));

		element.dispatchEvent(stamped(press, 1000));
		drive(0.5);
		element.dispatchEvent(cursorAt(650, 180));
		drive(3);

		expect(simulation.travel.speed).toBeGreaterThan(0);
		expect(simulation.travel.distance).toBeGreaterThan(stopped + 2);
	});

	it("sends a pulse when a short click is released", () => {
		attach(new MouseInput(context));

		element.dispatchEvent(pointer("pointerdown", 1000));
		const beforeRelease = pulse.mock.calls.length;
		element.dispatchEvent(pointer("pointerup", 1000 + shortPress));

		expect(beforeRelease).toBe(0);
		expect(pulse).toHaveBeenCalledOnce();
	});

	it("does not brake for the secondary button", () => {
		const input = attach(new MouseInput(context));

		element.dispatchEvent(pointer("pointerdown", 1000, 2));

		expect(input.braking).toBe(false);
	});

	it("clears the brake without a pulse when the pointer leaves the forest", () => {
		const input = attach(new MouseInput(context));
		element.dispatchEvent(pointer("pointerdown", 1000));

		element.dispatchEvent(pointer("pointerleave", 1000 + shortPress));

		expect(input.braking).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("ignores a press that starts in an overlay, so its controls still work", () => {
		const input = attach(new MouseInput(context));
		const control = overlayControl();

		control.dispatchEvent(pointer("pointerdown", 1000));
		const held = input.braking;
		control.dispatchEvent(pointer("pointerup", 1000 + shortPress));

		expect(held).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("clears the brake when the window loses focus", () => {
		const input = attach(new MouseInput(context));
		element.dispatchEvent(pointer("pointerdown", 1000));

		window.dispatchEvent(new Event("blur"));

		expect(input.braking).toBe(false);
		expect(simulation.pointer.away).toBe(true);
	});
});

describe("KeyboardInput", () => {
	it("brakes while Space is held and sends no pulse after a long hold", () => {
		const input = attach(new KeyboardInput(context));

		element.dispatchEvent(key("keydown", " ", 1000));
		const held = input.braking;
		element.dispatchEvent(key("keyup", " ", 1000 + longPress));

		expect(held).toBe(true);
		expect(input.braking).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("ignores a key whose name only matches a property every object inherits", () => {
		const input = attach(new KeyboardInput(context));
		const { pointer: guide } = simulation;
		const before = { x: guide.x, y: guide.y };

		element.dispatchEvent(key("keydown", "constructor", 1000));
		input.update(1);

		expect({ x: guide.x, y: guide.y }).toEqual(before);
	});

	it.each([
		["Ctrl", { ctrlKey: true }],
		["Alt", { altKey: true }],
		["Meta", { metaKey: true }],
	])("leaves an arrow pressed with %s to the browser", (_modifier, modifiers) => {
		const input = attach(new KeyboardInput(context));
		const arrow = key("keydown", "ArrowLeft", 1000, modifiers);

		element.dispatchEvent(arrow);

		expect(input.engaged).toBe(false);
		expect(arrow.defaultPrevented).toBe(false);
	});

	it("leaves Space and Enter pressed with a modifier to the browser", () => {
		const input = attach(new KeyboardInput(context));
		const space = key("keydown", " ", 1000, { ctrlKey: true });
		const enter = key("keydown", "Enter", 1000, { metaKey: true });

		element.dispatchEvent(space);
		element.dispatchEvent(enter);

		expect(input.braking).toBe(false);
		expect(space.defaultPrevented).toBe(false);
		expect(enter.defaultPrevented).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("lets go of held keys when Meta is released, because macOS sends no keyup for a key released while it is down", () => {
		const input = attach(new KeyboardInput(context));
		element.dispatchEvent(key("keydown", "ArrowLeft", 1000));
		element.dispatchEvent(key("keydown", " ", 1000));
		element.dispatchEvent(key("keydown", "Meta", 1100, { metaKey: true }));

		element.dispatchEvent(key("keyup", "Meta", 1200));

		expect(input.engaged).toBe(false);
		expect(input.braking).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("sends a pulse when Space is tapped", () => {
		attach(new KeyboardInput(context));

		element.dispatchEvent(key("keydown", " ", 1000));
		element.dispatchEvent(key("keyup", " ", 1000 + shortPress));

		expect(pulse).toHaveBeenCalledOnce();
	});

	it("leaves keys pressed in an overlay to its controls", () => {
		const input = attach(new KeyboardInput(context));
		const control = overlayControl();
		const space = key("keydown", " ", 1000);
		const arrow = key("keydown", "ArrowLeft", 1000);

		control.dispatchEvent(space);
		control.dispatchEvent(arrow);
		control.dispatchEvent(key("keydown", "Enter", 1000));

		expect(input.braking).toBe(false);
		expect(space.defaultPrevented).toBe(false);
		expect(arrow.defaultPrevented).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("sends a pulse as soon as Enter is pressed, without braking", () => {
		const input = attach(new KeyboardInput(context));

		element.dispatchEvent(key("keydown", "Enter", 1000));

		expect(pulse).toHaveBeenCalledOnce();
		expect(input.braking).toBe(false);
	});

	it("backs the traveller up while Space and the down arrow are held", () => {
		const input = attach(new KeyboardInput(context));
		holdOnTrack(simulation, 4);
		const drive = (seconds: number): void => runSimulation(simulation, seconds, () => applyInputs([input], simulation, frame));

		element.dispatchEvent(key("keydown", " ", 1000));
		drive(1.5);
		element.dispatchEvent(key("keydown", "ArrowDown", 2500));
		drive(2);

		expect(simulation.travel.speed).toBeLessThan(0);
		expect(simulation.travel.distance).toBeLessThan(simulation.travel.furthest - 0.5);
	});

	it("drives the traveller forward from a stop while Space and the up arrow are held", () => {
		const input = attach(new KeyboardInput(context));
		travelThenPause(simulation, 4, 4);
		const stopped = simulation.travel.distance;
		const drive = (seconds: number): void => runSimulation(simulation, seconds, () => applyInputs([input], simulation, frame));

		element.dispatchEvent(key("keydown", " ", 1000));
		drive(0.5);
		element.dispatchEvent(key("keydown", "ArrowUp", 1500));
		drive(3);

		expect(simulation.travel.speed).toBeGreaterThan(0);
		expect(simulation.travel.distance).toBeGreaterThan(stopped + 1);
	});

	it("keeps the pointer held while an arrow key is down and lets go when it is released", () => {
		const input = attach(new KeyboardInput(context));
		const { pointer: guide } = simulation;

		element.dispatchEvent(key("keydown", "ArrowRight", 1000));
		applyInputs([input], simulation, frame);
		const held = guide.held;
		element.dispatchEvent(key("keyup", "ArrowRight", 1500));
		applyInputs([input], simulation, frame);

		expect(held).toBe(true);
		expect(guide.held).toBe(false);
	});
});

describe("TouchInput", () => {
	const start = { x: 200, y: 400 };
	const secondFinger = { x: 280, y: 400 };
	const longDrag = 200;
	// Long enough after a pause begins for a coast from full speed to come to rest.
	const restSeconds = 4;

	beforeEach(() => {
		vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 390, 844));
	});

	function drive(input: TouchInput, seconds: number): void {
		runSimulation(simulation, seconds, () => applyInputs([input], simulation, frame));
	}

	// Lands a second finger beside the first, then draws both by the same amount.
	function twoFingerDrag(dx: number, dy: number): void {
		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 5 }));
		element.dispatchEvent(touch("pointerdown", { ...secondFinger, pointerId: 6, primary: false }));
		element.dispatchEvent(touch("pointermove", { x: start.x + dx, y: start.y + dy, pointerId: 5 }));
		element.dispatchEvent(touch("pointermove", { x: secondFinger.x + dx, y: secondFinger.y + dy, pointerId: 6, primary: false }));
	}

	it("guides without braking when a touch begins while the traveller is moving", () => {
		const input = attach(new TouchInput(context));
		holdOnTrack(simulation, 4);
		const guideY = simulation.pointer.y;

		element.dispatchEvent(touch("pointerdown", start));
		element.dispatchEvent(touch("pointermove", { x: start.x, y: start.y + longDrag }));

		expect(input.engaged).toBe(true);
		expect(input.braking).toBe(false);
		expect(simulation.pointer.y).toBeLessThan(guideY);
	});

	it("lets go of a touch when the window loses focus", () => {
		const input = attach(new TouchInput(context));
		element.dispatchEvent(touch("pointerdown", start));
		const engaged = input.engaged;

		window.dispatchEvent(new Event("blur"));

		expect(engaged).toBe(true);
		expect(input.engaged).toBe(false);
	});

	it("lets go of a touch when the page is hidden", () => {
		const input = attach(new TouchInput(context));
		element.dispatchEvent(touch("pointerdown", start));
		const engaged = input.engaged;

		setVisibility("hidden");

		expect(engaged).toBe(true);
		expect(input.engaged).toBe(false);
	});

	it("follows a new first touch when the previous touch's end was lost", () => {
		const input = attach(new TouchInput(context));
		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 5 }));
		const guideX = simulation.pointer.x;

		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 6 }));
		element.dispatchEvent(touch("pointermove", { x: start.x + longDrag, y: start.y, pointerId: 6 }));
		element.dispatchEvent(touch("pointerup", { x: start.x + longDrag, y: start.y, pointerId: 6 }));

		expect(input.engaged).toBe(false);
		expect(simulation.pointer.x).toBeGreaterThan(guideX);
	});

	it("clears a touch whose end was lost when the next first touch starts on an overlay, without starting one there", () => {
		const input = attach(new TouchInput(context));
		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 5 }));
		const control = overlayControl();
		const engaged = input.engaged;

		control.dispatchEvent(touch("pointerdown", { ...start, pointerId: 6 }));

		expect(engaged).toBe(true);
		expect(input.engaged).toBe(false);
	});

	it("holds a traveller that stopped over the trail still while the finger rests", () => {
		const input = attach(new TouchInput(context));
		holdOnTrack(simulation, 4);
		drive(input, 9);

		element.dispatchEvent(touch("pointerdown", start));
		drive(input, 2);

		expect(input.braking).toBe(true);
		expect(simulation.travel.speed).toBeLessThan(0.01);
	});

	it("guides without braking when a touch begins while the traveller is still coasting after the movement state ends", () => {
		const input = attach(new TouchInput(context));
		holdOnTrack(simulation, 4);
		runUntil(simulation, 8, () => !simulation.movement.isMoving);
		const coasting = simulation.travel.speed;

		element.dispatchEvent(touch("pointerdown", start));

		expect(simulation.movement.isMoving).toBe(false);
		expect(coasting).toBeGreaterThan(config.travel.maxSpeed * 0.2);
		expect(input.braking).toBe(false);
	});

	it.each([
		["up", 0, -longDrag],
		["down", 0, longDrag],
		["sideways", longDrag, 0],
	])("releases the hold and guides when one finger drags %s", (_direction, dx, dy) => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);
		element.dispatchEvent(touch("pointerdown", start));

		element.dispatchEvent(touch("pointermove", { x: start.x + dx, y: start.y + dy }));

		expect(input.braking).toBe(false);
		expect(input.brakeDrag).toBeNull();
	});

	it("reports no drag while a single held finger drifts within a tap", () => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);
		element.dispatchEvent(touch("pointerdown", start));

		element.dispatchEvent(touch("pointermove", { x: start.x, y: start.y + config.input.tapMaxDistance * 0.8 }));

		expect(input.braking).toBe(true);
		expect(input.brakeDrag).toBe(0);
	});

	it("brakes once a second finger lands while the traveller is moving", () => {
		const input = attach(new TouchInput(context));
		holdOnTrack(simulation, 4);
		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 5 }));
		const guiding = input.braking;

		element.dispatchEvent(touch("pointerdown", { ...secondFinger, pointerId: 6, primary: false }));

		expect(guiding).toBe(false);
		expect(input.braking).toBe(true);
		expect(input.brakeDrag).toBe(0);
	});

	it("backs the traveller up when two fingers drag down from a stop", () => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);

		twoFingerDrag(0, longDrag);
		drive(input, 2);

		expect(simulation.travel.speed).toBeLessThan(0);
		expect(simulation.travel.distance).toBeLessThan(simulation.travel.furthest - 0.5);
	});

	it("moves the traveller forward when two fingers drag up from a stop", () => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);
		const stopped = simulation.travel.distance;

		twoFingerDrag(0, -longDrag);
		drive(input, 2);

		expect(simulation.travel.speed).toBeGreaterThan(0);
		expect(simulation.travel.distance).toBeGreaterThan(stopped + 0.5);
	});

	it.each([
		["down", 1],
		["up", -1],
	])("reaches full speed %s with a two-finger drag of about 100 pixels", (_direction, sign) => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);

		twoFingerDrag(0, sign * 105);

		expect(sign * (input.brakeDrag ?? 0)).toBeGreaterThanOrEqual(config.travel.reverseDeadZone + config.travel.reverseRange);
	});

	it("keeps driving when the two fingers drift sideways", () => {
		const input = attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);

		twoFingerDrag(longDrag * 2, longDrag);

		expect(input.braking).toBe(true);
		expect(input.brakeDrag).toBeGreaterThan(config.travel.reverseDeadZone);
	});

	it("keeps braking with no drag once one of two fingers lifts, until the last one lifts", () => {
		const input = attach(new TouchInput(context));
		twoFingerDrag(0, longDrag);
		element.dispatchEvent(touch("pointerup", { x: secondFinger.x, y: secondFinger.y + longDrag, pointerId: 6, primary: false }));
		element.dispatchEvent(touch("pointermove", { x: start.x, y: start.y + longDrag * 2, pointerId: 5 }));
		const oneLeft = { braking: input.braking, drag: input.brakeDrag };

		element.dispatchEvent(touch("pointerup", { x: start.x, y: start.y + longDrag * 2, pointerId: 5 }));

		expect(oneLeft).toEqual({ braking: true, drag: 0 });
		expect(input.engaged).toBe(false);
	});

	it("drives again when a finger lands beside the one left down", () => {
		const input = attach(new TouchInput(context));
		twoFingerDrag(0, 0);
		element.dispatchEvent(touch("pointerup", { ...secondFinger, pointerId: 6, primary: false }));

		element.dispatchEvent(touch("pointerdown", { ...secondFinger, pointerId: 7, primary: false }));
		element.dispatchEvent(touch("pointermove", { x: secondFinger.x, y: secondFinger.y + longDrag, pointerId: 7, primary: false }));

		expect(input.brakeDrag).toBeGreaterThan(0);
	});

	it("ignores a third finger", () => {
		const input = attach(new TouchInput(context));
		twoFingerDrag(0, 0);

		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 7, primary: false }));
		element.dispatchEvent(touch("pointermove", { x: start.x, y: start.y + longDrag, pointerId: 7, primary: false }));

		expect(input.brakeDrag).toBe(0);
	});

	it("ignores a second finger that lands on an overlay", () => {
		const input = attach(new TouchInput(context));
		holdOnTrack(simulation, 4);
		element.dispatchEvent(touch("pointerdown", { ...start, pointerId: 5 }));
		const control = overlayControl();

		control.dispatchEvent(touch("pointerdown", { ...secondFinger, pointerId: 6, primary: false }));

		expect(input.braking).toBe(false);
	});

	it("sends no pulse when two fingers tap together", () => {
		attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);

		twoFingerDrag(0, 0);
		element.dispatchEvent(touch("pointerup", { ...secondFinger, pointerId: 6, primary: false }));
		element.dispatchEvent(touch("pointerup", { ...start, pointerId: 5 }));

		expect(pulse).not.toHaveBeenCalled();
	});

	it("sends a pulse on a quick tap at a stop", () => {
		attach(new TouchInput(context));
		travelThenPause(simulation, 4, restSeconds);

		element.dispatchEvent(touch("pointerdown", { ...start, timeStamp: 1000 }));
		element.dispatchEvent(touch("pointerup", { ...start, timeStamp: 1000 + config.input.tapMaxDuration * 0.5 * millisecondsPerSecond }));

		expect(pulse).toHaveBeenCalledOnce();
	});
});

describe("KeyboardInput with easy movement", () => {
	const easy = withConfig({ accessibility: { easyMovement: true } });

	function easyKeyboard(): KeyboardInput {
		return attach(new KeyboardInput({ ...context, getConfig: () => easy }));
	}

	it("starts the ride with the up arrow rather than moving the guide point", () => {
		const input = easyKeyboard();
		const before = simulation.pointer.y;

		element.dispatchEvent(key("keydown", "ArrowUp", 1000));
		input.update(1);

		expect(simulation.ride.active).toBe(true);
		expect(simulation.pointer.y).toBe(before);
	});

	it("stops the ride with the down arrow", () => {
		easyKeyboard();
		simulation.ride.start();

		element.dispatchEvent(key("keydown", "ArrowDown", 1000));

		expect(simulation.ride.active).toBe(false);
	});

	it("stops a ride with Space, without braking or sending a pulse", () => {
		const input = easyKeyboard();
		simulation.ride.start();

		element.dispatchEvent(key("keydown", " ", 1000));
		const braking = input.braking;
		element.dispatchEvent(key("keyup", " ", 1000 + shortPress));

		expect(simulation.ride.active).toBe(false);
		expect(braking).toBe(false);
		expect(pulse).not.toHaveBeenCalled();
	});

	it("still sends a pulse with a tap of Space when there is no ride to stop", () => {
		easyKeyboard();

		element.dispatchEvent(key("keydown", " ", 1000));
		element.dispatchEvent(key("keyup", " ", 1000 + shortPress));

		expect(pulse).toHaveBeenCalledOnce();
	});

	it("still steers with the side arrows", () => {
		const input = easyKeyboard();

		element.dispatchEvent(key("keydown", "ArrowLeft", 1000));

		expect(input.engaged).toBe(true);
	});

	it("leaves the up arrow to guide the spark while easy movement is off", () => {
		const input = attach(new KeyboardInput(context));

		element.dispatchEvent(key("keydown", "ArrowUp", 1000));

		expect(simulation.ride.active).toBe(false);
		expect(input.engaged).toBe(true);
	});
});
