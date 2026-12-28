import { mx_noise_float, positionGeometry, uniform, vec3 } from "three/tsl";
import { Color, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { type PaletteColour, setColour } from "../shared/colour";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase } from "./instanceSeed";

// Wood with its grain running along the geometry's local X axis: streaks that are long along the piece and fine
// across it. Every piece it draws lies along X. The grain reads the untransformed geometry position, because
// instancing turns positionLocal into a world position. `acrossScale` is roughly how many metres one geometry unit
// spans across the piece, so the streaks keep a similar spacing on roots and on unit boxes.
export class WoodMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly woodColour = uniform(new Color());
	readonly torchShare?: Node<"float">;
	private readonly _tone: PaletteColour;

	// Roots and boardwalk timber take the full torch, so only an upright marker post passes a share.
	constructor(tone: PaletteColour, roughness: number, acrossScale: number, torchShare?: Node<"float">) {
		super({ roughness, metalness: 0 });
		this.torchShare = torchShare;
		this._tone = tone;
		const grainSpace = positionGeometry.mul(vec3(1, acrossScale, acrossScale)).add(instancePhase());
		const grain = mx_noise_float(grainSpace.mul(vec3(2.5, 22, 22)));
		const knots = mx_noise_float(grainSpace.mul(vec3(9, 4, 4)).add(5.3));
		this.colorNode = this.woodColour.mul(grain.mul(0.25).add(0.85).sub(knots.max(0).mul(0.25)));
	}

	sync(config: ExperienceConfig): void {
		setColour(this.woodColour.value, config.palette[this._tone]);
	}
}
