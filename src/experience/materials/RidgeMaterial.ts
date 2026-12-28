import { mix, smoothstep, uniform, uv } from "three/tsl";
import { Color, MeshBasicNodeMaterial } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";

const ridgeRimBase = 0.004;
const ridgeRimDepth = 0.008;
const horizon = new Color();

// Distant hills and escarpment: fog-coloured at the hidden base, rising to the ridge colour at the skyline. A ridge's
// depth runs from 0 for the nearest to 1 for the furthest, which haze fades towards the horizon.
export class RidgeMaterial extends MeshBasicNodeMaterial {
	readonly ridgeColour = uniform(new Color());
	readonly baseColour = uniform(new Color());
	readonly rimColour = uniform(new Color());
	readonly rimStrength = uniform(0);
	private readonly _depth: number;

	constructor(depth: number) {
		super({ depthWrite: true });
		this._depth = depth;
		this.fog = false;
		const height = uv().y;
		const body = mix(this.baseColour, this.ridgeColour, smoothstep(0.55, 0.92, height));
		const rim = smoothstep(0.985, 1, height).mul(this.rimStrength);
		this.colorNode = body.add(this.rimColour.mul(rim));
	}

	sync(config: ExperienceConfig): void {
		const { backdrop, palette } = config;
		setColour(this.ridgeColour.value, palette.ridge).lerp(setColour(horizon, palette.skyHorizon), this._depth * backdrop.haze);
		setColour(this.baseColour.value, palette.fog);
		setColour(this.rimColour.value, palette.moon);
		this.rimStrength.value = backdrop.moonEnabled ? ridgeRimBase + this._depth * ridgeRimDepth : 0;
	}
}
