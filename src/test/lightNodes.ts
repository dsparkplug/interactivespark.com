import { float } from "three/tsl";
import { type Light, LightsNode, type Material, MeshStandardNodeMaterial, type Node, type NodeBuilder, StandardNodeLibrary } from "three/webgpu";

// Just enough of a node builder for three to find a light's node and for that node to set up the light it gives.
export function lightBuilder(material: Material | null = null): NodeBuilder {
	const renderer = { library: new StandardNodeLibrary() };
	return { renderer, context: { materialLightings: [] }, material, getDataFromNode: () => ({}) } as unknown as NodeBuilder;
}

// The nodes three draws a light with.
export function nodesForLight(light: Light): Node[] {
	return new LightsNode().setLights([light]).setupLightsNode(lightBuilder());
}

export function usesNode(graph: Node | undefined, part: Node): boolean {
	let found = false;
	graph?.traverse((node) => {
		found ||= node === part;
	});
	return found;
}

// A material that takes a quarter of the torch, and the node that holds its share.
export function sharingMaterial(): { material: Material; share: Node<"float"> } {
	const share = float(0.25);
	return { material: Object.assign(new MeshStandardNodeMaterial(), { torchShare: share }), share };
}
