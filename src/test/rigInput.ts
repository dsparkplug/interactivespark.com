import type { RigInput } from "../experience/simulation/CameraRig";

// A camera looking along the trail with the pointer centred and nothing turning or tilting it.
export function rigInput(overrides: Partial<RigInput> = {}): Readonly<RigInput> {
	return { distance: 0, lateral: 0, pointerX: 0, pointerY: 0, motionScale: 1, roll: 0, look: 0, pitch: 0, ...overrides };
}
