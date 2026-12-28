import { uniform } from "three/tsl";
import { AdditiveBlending, Color, SpriteNodeMaterial } from "three/webgpu";
import { softDisc } from "./softDisc";

// A soft additive disc. Values above 1 are intentional: they push the sprite into the bloom pass.
export class GlowSpriteMaterial extends SpriteNodeMaterial {
	readonly glowColour = uniform(new Color());
	readonly glowIntensity = uniform(1);
	readonly glowOpacity = uniform(1);

	constructor(falloff: number) {
		super();
		this.colorNode = this.glowColour.mul(this.glowIntensity);
		this.opacityNode = softDisc(falloff).mul(this.glowOpacity);
		this.transparent = true;
		this.depthWrite = false;
		this.blending = AdditiveBlending;
		this.toneMapped = false;
	}
}
