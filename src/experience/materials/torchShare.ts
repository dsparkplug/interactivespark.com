import type { Material, Node, NodeBuilder } from "three/webgpu";
import type { TorchShare } from "../types/TorchShare";

function sharesTorch(material: Material): material is Material & TorchShare {
	return "torchShare" in material;
}

// Scales a light by the share of the torch that the material being built takes. The spark and a fire both follow it, so
// each family of surfaces keeps the balance it was tuned to under the torch.
export function scaledByTorchShare(builder: NodeBuilder, light: Node<"vec3">): Node<"vec3"> {
	const { material } = builder;
	const share = material && sharesTorch(material) ? material.torchShare : undefined;
	return share ? light.mul(share) : light;
}
