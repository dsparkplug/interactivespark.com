import { useEffect, useEffectEvent } from "react";
import { useExperience } from "../scene/ExperienceContext";
import type { DiscoveryType } from "../types/Discovery";
import { discoveryAssetsLoaded, discoveryVariantCount } from "./models/registry";

// Calls onReady once for each variant of each type whose assets have loaded. A variant whose model fails is left out,
// because the asset library has already warned.
export function useDiscoveryAssetsReady(
	types: readonly DiscoveryType[],
	onReady: (type: DiscoveryType, variant: number) => void,
): void {
	const { assets, config } = useExperience();
	const ready = useEffectEvent(onReady);

	useEffect(() => {
		let cancelled = false;
		for (const type of types) {
			for (let variant = 0; variant < discoveryVariantCount(type); variant++) {
				discoveryAssetsLoaded(type, variant, assets, config.current.textures.enabled).then(() => {
					if (!cancelled)
						ready(type, variant);
				}, () => undefined);
			}
		}
		return () => {
			cancelled = true;
		};
	}, [types, assets, config]);
}
