import { float, smoothstep, uniform } from "three/tsl";
import { AdditiveBlending, MeshBasicNodeMaterial } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import type { FungusMaterial } from "./FungusMaterial";
import { discDistance } from "./softDisc";

// The faint green light a ghost fungus cluster casts on the litter and bark around it, faked with soft additive discs
// because a real light per cluster would cost far more. It breathes with the cluster and fades in the torch.
export class FungusPoolMaterial extends MeshBasicNodeMaterial {
	readonly intensity = uniform(0);

	constructor(fungus: FungusMaterial) {
		super({ transparent: true, depthWrite: false, blending: AdditiveBlending });
		this.colorNode = fungus.glowColour.mul(this.intensity).mul(fungus.pulse);
		this.opacityNode = float(1).sub(smoothstep(0, 1, discDistance())).pow(2);
	}

	sync(config: ExperienceConfig): void {
		this.intensity.value = config.ambient.fungusPoolIntensity;
	}
}
