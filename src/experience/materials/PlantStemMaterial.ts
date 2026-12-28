import { attribute, mix, mx_noise_float, positionGeometry, positionLocal, uniform, uv, vec3 } from "three/tsl";
import { Color, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import { setColour } from "../shared/colour";
import type { TorchShare } from "../types/TorchShare";
import { instancePhase, seedPhase } from "./instanceSeed";
import type { SparkField } from "./SparkField";
import { plantSway } from "./windSway";

// Per instance: the phase of its plant's sway, and how far its base and its tip sway in metres.
export const plantStemAttribute = "plantStem";

// The stems and trunks of the native plants. Each end sways as far as whatever joins it there: the next length of stem,
// or a spray of leaves (see PlantMaterial).
export class PlantStemMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly stemColour = uniform(new Color());
	readonly torchShare: Node<"float">;

	constructor(field: SparkField) {
		super({ roughness: 0.9, metalness: 0 });
		this.torchShare = field.plantTorchShare;

		const grainSpace = positionGeometry.mul(vec3(3, 2.5, 2.5)).add(instancePhase());
		this.colorNode = this.stemColour.mul(mx_noise_float(grainSpace).mul(0.3).add(0.9));

		const stem = attribute<"vec3">(plantStemAttribute, "vec3");
		const reach = mix(stem.y, stem.z, uv().y);
		this.positionNode = positionLocal.add(plantSway(field, seedPhase(stem.x), reach));
	}

	sync(config: ExperienceConfig): void {
		setColour(this.stemColour.value, config.palette.plantStem);
	}
}
