import { AssetLibrary } from "../experience/assets/AssetLibrary";
import type { ModelContext } from "../experience/discoveries/models/DiscoveryVisual";
import { SparkField } from "../experience/materials/SparkField";
import type { DiscoveryType } from "../experience/types/Discovery";
import type { DiscoveryLight } from "../experience/types/DiscoveryLight";
import { defaultConfig } from "./configs";

// What a model of the given type is lit by, from a spark field of its own.
export function discoveryLight(type: DiscoveryType): DiscoveryLight {
	return new SparkField().discoveryLight(type);
}

// What a model's factory is given, lit as the given type, with an asset library of its own.
export function modelContext(type: DiscoveryType): ModelContext {
	return { light: discoveryLight(type), assets: new AssetLibrary(512, () => defaultConfig.downloads) };
}
