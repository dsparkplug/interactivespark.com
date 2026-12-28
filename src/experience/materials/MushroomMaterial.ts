import { DoubleSide, MeshStandardNodeMaterial, type Node, type Texture } from "three/webgpu";
import type { ExperienceConfig } from "../config/schema";
import type { TorchShare } from "../types/TorchShare";

const roughness = 0.6;

// The vermilion grisette's photographed texture. It is double-sided because the cup around the base of the stem is
// a thin shell, seen from inside as well as out.
export class MushroomMaterial extends MeshStandardNodeMaterial implements TorchShare {
	readonly torchShare: Node<"float">;

	constructor(map: Texture | null, torchShare: Node<"float">) {
		super({ map, roughness, metalness: 0, side: DoubleSide });
		this.torchShare = torchShare;
	}

	// The colour multiplies the texture, so a brightness below 1 darkens it and one above 1 brightens it.
	sync(config: ExperienceConfig): void {
		this.color.setScalar(config.mushrooms.brightness);
	}
}
