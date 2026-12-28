import { float, uv } from "three/tsl";
import type { Node } from "three/webgpu";

// Distance from the middle of a sprite or disc, as a fraction of its radius, so 1 at the rim.
export function discDistance(): Node<"float"> {
	return uv().sub(0.5).length().mul(2);
}

// Full in the middle of a sprite and fading to nothing at its rim; a higher power keeps the light nearer the middle.
export function softDisc(power: number): Node<"float"> {
	return float(1).sub(discDistance()).clamp(0, 1).pow(power);
}
