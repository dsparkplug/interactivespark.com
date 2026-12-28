import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { QualityLevel } from "../types/QualityLevel";
import type { ConfigStore } from "./ConfigStore";
import type { ExperienceConfig } from "./schema";

// Re-renders only when the selected value changes (shallowly), so geometry rebuilds happen only for the keys a
// component depends on.
export function useConfigSelector<T>(store: ConfigStore, selector: (config: ExperienceConfig) => T): T {
	return useStore(store.api, useShallow((state) => selector(state.config)));
}

export function useQualityLevel(store: ConfigStore): QualityLevel {
	return useStore(store.api, (state) => state.qualityLevel);
}
