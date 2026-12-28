import { createContext, useContext } from "react";
import type { AssetLibrary } from "../assets/AssetLibrary";
import type { LoadingWork } from "../assets/LoadingWork";
import type { ConfigStore } from "../config/ConfigStore";
import type { QualityGovernor } from "../config/QualityGovernor";
import type { InputSource } from "../input/InputSource";
import type { SparkField } from "../materials/SparkField";
import type { GpuParticleSystem } from "../particles/GpuParticleSystem";
import type { Simulation } from "../simulation/Simulation";

export interface ExperienceRuntime {
	readonly simulation: Simulation;
	readonly config: ConfigStore;
	readonly sparkField: SparkField;
	readonly particles: GpuParticleSystem;
	readonly inputs: readonly InputSource[];
	readonly adaptiveQuality: boolean;
	readonly assets: AssetLibrary;
	readonly loadingWork: LoadingWork;
	readonly qualityGovernor: QualityGovernor;
}

export const ExperienceContext = createContext<ExperienceRuntime | null>(null);

export function useExperience(): ExperienceRuntime {
	const runtime = useContext(ExperienceContext);
	if (!runtime)
		throw new Error("useExperience must be used inside the interactive forest.");

	return runtime;
}
