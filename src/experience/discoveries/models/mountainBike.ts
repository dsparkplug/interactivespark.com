import { ModelDimension } from "../../types/Assets";
import { ModelOrientation } from "../../types/Discovery";
import type { GltfModelOptions } from "./GltfDiscoveryModel";

// The downloaded bike model, shared by the bike on its own and the biker beside it. Its footing is the wheelbase.
export const mountainBikeOptions: GltfModelOptions = {
	size: 1.85,
	dimension: ModelDimension.Length,
	orientation: ModelOrientation.AgainstTree,
	lean: -0.2,
	footing: 1.2,
};
