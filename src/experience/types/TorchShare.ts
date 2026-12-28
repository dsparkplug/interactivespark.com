import type { Node } from "three/webgpu";

// The part of the torch something is lit by, from 0 to 1. An upright surface faces the torch square on and takes its
// full strength, while the ground takes it at a glancing angle, so pale upright surfaces would otherwise glare.
// Without a share, a material takes the full torch.
export interface TorchShare {
	readonly torchShare?: Node<"float">;
}
