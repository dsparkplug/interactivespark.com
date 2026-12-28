import { deepMerge } from "../experience/config/deepMerge";
import defaults from "../experience/config/experience.json";
import { parseDefaults } from "../experience/config/resolveConfig";
import type { ExperienceConfig } from "../experience/config/schema";
import { PlantSpecies } from "../experience/types/Plants";

export const defaultConfig = parseDefaults(defaults);

// The defaults, or another configuration, with overrides applied.
export function withConfig(overrides: unknown, base: unknown = defaults): ExperienceConfig {
	return parseDefaults(deepMerge(base, overrides));
}

// Leaves out the native plants. They are fitted in around everything else in a chunk and change none of it, but a
// discovery is never placed behind one. Placing them is most of the work of building a chunk, and coverage makes it many
// times slower.
export const noPlants = { plants: Object.fromEntries(Object.values(PlantSpecies).map((species) => [species, { perChunk: 0 }])) };

// Every pause places a discovery and no cue is rolled, so a test can wait for one, in a whole forest and in one without
// its native plants.
export const eagerWithPlants = withConfig({ discoveries: { revealProbability: 1, cueProbability: 0, minimumInterval: 0 } });
export const eagerConfig = withConfig(noPlants, eagerWithPlants);

// Every stretch of travel rolls a cue and no pause places a discovery. There are no native plants.
export const cueingConfig = withConfig({ ...noPlants, discoveries: { revealProbability: 0, cueProbability: 1, minimumInterval: 0 } });
