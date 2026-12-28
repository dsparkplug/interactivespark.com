import type { Node } from "three/webgpu";
import type { SparkField } from "../materials/SparkField";
import type { TorchShare } from "./TorchShare";

// What a discovery's materials are lit by: the spark's shared uniforms and its type's own share of the torch.
export interface DiscoveryLight extends TorchShare {
	readonly field: SparkField;
	readonly torchShare: Node<"float">;
}
