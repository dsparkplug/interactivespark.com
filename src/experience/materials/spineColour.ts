import { attribute, color, materialColor, mix, smoothstep } from "three/tsl";
import type { Node } from "three/webgpu";

// The per-vertex attribute that the asset build puts the spine heights in, as the first of a pair.
export const spineAttribute = "_spine_height";

// Pale spines over darker fur, the contrast that makes an echidna recognisable, for a model whose texture paints its
// spines the same colour as its fur. Fur is how much of the texture's own brightness the fur keeps.
export interface SpineColours {
	fur: number;
	spine: string;
}

// Where along a spine's height, from the body (0) to the tallest tips (1), the spine colour fades in. Starting above the
// low bumps of the face and feet keeps them the colour of the fur.
const spineFrom = 0.12;
const spineTo = 0.26;

// The colour is opaque, as the fur and spines of the models that use it are.
export function spineColour(colours: SpineColours): Node<"vec3"> {
	const height = attribute<"vec2">(spineAttribute, "vec2").x;
	return mix(materialColor.mul(colours.fur), color(colours.spine), smoothstep(spineFrom, spineTo, height));
}
