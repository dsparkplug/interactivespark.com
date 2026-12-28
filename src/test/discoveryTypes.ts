import { discoveryDefinitions } from "../experience/discoveries/definitions";
import { AnchorKind, DiscoveryType } from "../experience/types/Discovery";

// The discovery types that can be placed on any of the given anchor kinds, so a list in a test follows the definitions.
export function typesOn(...kinds: AnchorKind[]): DiscoveryType[] {
	return Object.values(DiscoveryType).filter((type) => discoveryDefinitions[type].kinds.some((kind) => kinds.includes(kind)));
}

export const treeAnimals = typesOn(AnchorKind.TrunkHigh, AnchorKind.Branch);
