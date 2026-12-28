import { dot, max, mix, positionLocal, pow, smoothstep, uniform } from "three/tsl";
import { BackSide, Color, MeshBasicNodeMaterial, Vector3 } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { Vec3 } from "../shared/vec3";

const skyMoonGlow = 0.12;

// Night sky: near-black overhead, a faint blue band at the horizon, and a soft halo around the moon.
export class SkyMaterial extends MeshBasicNodeMaterial {
	readonly top = uniform(new Color());
	readonly horizon = uniform(new Color());
	readonly moonColour = uniform(new Color());
	readonly moonDirection = uniform(new Vector3());
	readonly moonGlow = uniform(0);

	constructor() {
		super({ side: BackSide, depthWrite: false });
		this.fog = false;
		const direction = positionLocal.normalize();
		const height = smoothstep(-0.05, 0.55, direction.y);
		const facing = max(dot(direction, this.moonDirection), 0);
		const halo = pow(facing, 90).mul(0.5).add(pow(facing, 12).mul(0.05)).mul(this.moonGlow);
		this.colorNode = mix(this.horizon, this.top, height).add(this.moonColour.mul(halo));
	}

	sync(config: ExperienceConfig, moonDirection: Readonly<Vec3>): void {
		const { backdrop, palette } = config;
		setColour(this.top.value, palette.background);
		setColour(this.horizon.value, palette.skyHorizon);
		setColour(this.moonColour.value, palette.moon);
		this.moonDirection.value.copy(moonDirection);
		this.moonGlow.value = backdrop.moonEnabled ? backdrop.moonBrightness * skyMoonGlow : 0;
	}
}
