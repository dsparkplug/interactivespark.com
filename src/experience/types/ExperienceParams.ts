import type { DiscoveryType } from "./Discovery";
import type { FixedPlacement } from "./FixedPlacement";
import type { QualityLevel } from "./QualityLevel";
import type { RendererPreference } from "./RendererBackend";

// Which discovery models the model preview shows: every type, or one.
export type ModelPreviewChoice = { all: true } | { all: false; type: DiscoveryType };

export interface ExperienceParams {
	seed: number | null;
	quality: QualityLevel | null;
	renderer: RendererPreference;
	debug: boolean;
	test: boolean;
	config: unknown;
	preview: ModelPreviewChoice | null;
	previewScales: number[];
	previewEyeshine: boolean;
	previewThreat: boolean;
	place: FixedPlacement | null;
}
