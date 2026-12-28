import type { ExperienceConfig } from "../config/schema";
import type { GuideInput } from "../simulation/applyInputs";
import type { AttentionTracker } from "../simulation/AttentionTracker";
import type { MovementStateMachine } from "../simulation/MovementStateMachine";
import type { PointerTracker } from "../simulation/PointerTracker";
import type { Ride } from "../simulation/Ride";
import type { TravelController } from "../simulation/TravelController";
import type { ElementBounds } from "./ElementBounds";

// The parts of the simulation an input may touch: it moves the guide point, starts and stops the easy-movement ride, and
// asks whether the spark is at rest or on a discovery.
export interface InputTarget {
	pointer: Pick<PointerTracker, "moveBy" | "setPosition" | "leave">;
	ride: Pick<Ride, "active" | "start" | "stop">;
	movement: Readonly<Pick<MovementStateMachine, "isMoving">>;
	travel: Readonly<Pick<TravelController, "speed">>;
	attention: Readonly<Pick<AttentionTracker, "investigating">>;
}

export interface InputContext {
	simulation: InputTarget;
	getConfig: () => ExperienceConfig;
	press: () => void;
}

// Every way of guiding the spark (mouse, touch, keyboard) feeds the simulation through this shape. A source is engaged
// while held, such as a finger on the screen or a movement key, so a still guide point keeps travelling rather than
// coming to rest, and braking while its brake is held. A source that measures its own drag while braking reports it in
// screen units, positive downwards; otherwise the drag is measured from the guide point.
export interface InputSource extends GuideInput {
	attach(element: HTMLElement, bounds: ElementBounds): void;
	detach(): void;
}
