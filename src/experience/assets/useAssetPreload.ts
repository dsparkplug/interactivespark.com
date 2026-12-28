import { useEffect } from "react";
import { discoveryModelNames } from "../discoveries/models/registry";
import type { ExperienceRuntime } from "../scene/ExperienceContext";
import { ModelName } from "../types/Assets";
import { DiscoveryType } from "../types/Discovery";

// Music is included even while MusicDiscoveryLink has it turned off, because Feck Off AI mode can turn it back on without
// a restart.
const discoveryTypes = Object.values(DiscoveryType);

// Downloads start here rather than with the runtime, since React may create a runtime it then discards, and before
// the renderer is ready, so they overlap with creating it. AssetHold releases them from inside the canvas, and
// InteractiveForest does if the forest falls back without one.
export function useAssetPreload(runtime: ExperienceRuntime, enabled: boolean): void {
	useEffect(() => {
		if (!enabled)
			return;

		const { assets, config, simulation } = runtime;
		if (config.current.textures.enabled)
			assets.preloadTextures();
		assets.preload([...discoveryModelNames(discoveryTypes), ModelName.Bat]);
		// DiscoveryLayer marks each type ready once it has drawn every model the type needs, so one still downloading
		// when the loading screen lifts waits for them, and one whose model failed on every retry never appears.
		for (const type of discoveryTypes)
			simulation.discoveries.setLoaded(type, false);
	}, [runtime, enabled]);
}
