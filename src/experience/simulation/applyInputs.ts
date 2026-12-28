import type { Simulation } from "./Simulation";

// What the simulation reads each frame from one way of guiding the spark, such as the mouse, touch or keyboard.
export interface GuideInput {
	readonly engaged: boolean;
	readonly braking: boolean;
	readonly brakeDrag: number | null;
	update(dt: number): void;
}

// Gathers every input into the pointer before the simulation ticks. The pointer is held or braking while any input is,
// and the brake drag comes from the first input that measures one, so the order of the inputs sets the precedence.
// Inputs move by the same clamped step the simulation is about to take.
export function applyInputs(
	inputs: readonly GuideInput[],
	simulation: Pick<Simulation, "pointer" | "clock">,
	rawDelta: number,
): void {
	const dt = simulation.clock.step(rawDelta);
	let engaged = false;
	let braking = false;
	let brakeDrag: number | null = null;
	for (const input of inputs) {
		input.update(dt);
		engaged ||= input.engaged;
		braking ||= input.braking;
		brakeDrag ??= input.brakeDrag;
	}
	simulation.pointer.setHeld(engaged);
	simulation.pointer.setBraking(braking, brakeDrag);
}
