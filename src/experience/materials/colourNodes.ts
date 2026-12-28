import { mix, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";

const lumaWeights = vec3(0.2126, 0.7152, 0.0722);

// Blends a colour towards its own grey: 0 is fully grey and 1 leaves the colour unchanged.
export function withSaturation(colour: Node<"vec3">, saturation: Node<"float"> | number): Node<"vec3"> {
	const luma = colour.dot(lumaWeights);
	return mix(vec3(luma, luma, luma), colour, saturation);
}
