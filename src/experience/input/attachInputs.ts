import { ElementBounds } from "./ElementBounds";
import type { InputContext, InputSource } from "./InputSource";
import { KeyboardInput } from "./KeyboardInput";
import { MouseInput } from "./MouseInput";
import { TouchInput } from "./TouchInput";

export function createInputs(context: InputContext): InputSource[] {
	return [new MouseInput(context), new TouchInput(context), new KeyboardInput(context)];
}

// Every input, and anything else that follows the pointer over the forest, shares one measurement of its bounds.
export function attachInputs(inputs: readonly Pick<InputSource, "attach" | "detach">[], element: HTMLElement): () => void {
	const bounds = new ElementBounds(element);
	for (const input of inputs)
		input.attach(element, bounds);

	return () => {
		for (const input of inputs)
			input.detach();
		bounds.dispose();
	};
}
