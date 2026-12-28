import { normalize } from "three/tsl";
import { AnalyticLightNode, type Node, type NodeBuilder } from "three/webgpu";
import { ShapedLight } from "./ShapedLight";
import { sparkShading } from "./sparkLight";
import { scaledByTorchShare } from "./torchShare";

type DirectLight = ReturnType<AnalyticLightNode<ShapedLight>["setupDirect"]>;

// Replaces three's distance falloff with the torch, so the forest and models are lit by the same shape the
// discovery rules measure.
export class ShapedLightNode extends AnalyticLightNode<ShapedLight> {
	static get type(): string {
		return "ShapedLightNode";
	}

	override setupDirect(builder: NodeBuilder): DirectLight {
		const field = this.light?.field;
		if (!field)
			return undefined;

		// three's types give the light vector no node type, though it is always a vec3.
		const lightDirection = normalize(this.getLightVector(builder) as Node<"vec3">);
		return { lightDirection, lightColor: scaledByTorchShare(builder, sparkShading(field)) };
	}
}

export function registerShapedLight(): void {
	ShapedLight.registerNode(ShapedLightNode);
}
