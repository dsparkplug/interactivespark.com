import { cloneDeep, deepMerge, getAtPath, isPlainObject, setAtPath } from "./deepMerge";
import { type ExperienceConfig, experienceConfigSchema } from "./schema";

export enum ConfigLayerId {
	Defaults = "defaults",
	Quality = "quality",
	ReducedMotion = "reducedMotion",
	Comfort = "comfort",
	Developer = "developer",
}

// The layers applied over the defaults, in order. A later layer wins wherever two set the same value, so the
// developer layer overrides the visitor's comfort settings, which override reduced motion and the quality preset.
const layerOrder = [ConfigLayerId.Quality, ConfigLayerId.ReducedMotion, ConfigLayerId.Comfort, ConfigLayerId.Developer] as const;

// Each layer's values, a deep partial of the configuration except the defaults, which must be complete.
export interface ConfigLayers {
	[ConfigLayerId.Defaults]: unknown;
	[ConfigLayerId.Quality]?: unknown;
	[ConfigLayerId.ReducedMotion]?: unknown;
	[ConfigLayerId.Comfort]?: unknown;
	[ConfigLayerId.Developer]?: unknown;
}

export interface ConfigIssue {
	layer: ConfigLayerId;
	path: string;
	message: string;
}

interface ResolvedConfig {
	config: ExperienceConfig;
	issues: ConfigIssue[];
}

export function parseDefaults(values: unknown): ExperienceConfig {
	const result = experienceConfigSchema.safeParse(values);
	if (!result.success)
		throw new Error(`The default configuration is invalid: ${result.error.message}`);

	return result.data;
}

// Applies one partial layer over a valid configuration. Any value the schema rejects is reverted to the value
// underneath, so a bad edit in one layer degrades to the previous value rather than breaking the experience. Each
// pass fixes the problems it finds; a pass that finds only problems already fixed cannot make progress, so the layer
// is ignored.
function applyLayer(base: ExperienceConfig, id: ConfigLayerId, values: unknown, issues: ConfigIssue[]): ExperienceConfig {
	if (values === undefined)
		return base;

	if (!isPlainObject(values)) {
		issues.push({ layer: id, path: "", message: "A configuration layer must be an object." });
		return base;
	}

	const candidate = deepMerge(base, values);
	const repaired = new Set<string>();
	const repair = (path: readonly PropertyKey[], message: string, value: unknown): boolean => {
		const key = `${path.join(".")}\n${message}`;
		if (repaired.has(key))
			return false;

		repaired.add(key);
		issues.push({ layer: id, path: path.join("."), message });
		setAtPath(candidate, path, value);
		return true;
	};

	while (true) {
		const result = experienceConfigSchema.safeParse(candidate);
		if (result.success)
			return result.data;

		let progressed = false;
		for (const issue of result.error.issues) {
			if (issue.code === "unrecognized_keys") {
				for (const key of issue.keys)
					progressed = repair([...issue.path, key], "Unknown setting.", undefined) || progressed;
			} else {
				progressed = repair(issue.path, issue.message, cloneDeep(getAtPath(base, issue.path))) || progressed;
			}
		}
		if (!progressed)
			break;
	}

	issues.push({ layer: id, path: "", message: "The layer could not be repaired and was ignored." });
	return base;
}

export function resolveConfig(layers: Readonly<ConfigLayers>): ResolvedConfig {
	const issues: ConfigIssue[] = [];
	let config = parseDefaults(layers[ConfigLayerId.Defaults]);
	for (const id of layerOrder)
		config = applyLayer(config, id, layers[id], issues);
	return { config, issues };
}
