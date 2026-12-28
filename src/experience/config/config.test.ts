import { beforeAll, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { comfortLayer, defaultComfort } from "@/comfort/comfortStore";
import { eagerWithPlants, withConfig } from "../../test/configs";
import { selectedSettings } from "../../test/configSources";
import { travelThenPause } from "../../test/guideSpark";
import { watchReads } from "../../test/watchReads";
import { Simulation } from "../simulation/Simulation";
import { DiscoveryType } from "../types/Discovery";
import { PlantSpecies } from "../types/Plants";
import { QualityLevel } from "../types/QualityLevel";
import { ConfigStore } from "./ConfigStore";
import { getAtPath, isPlainObject } from "./deepMerge";
import defaults from "./experience.json";
import presets from "./presets.json";
import { higherQuality, lowerQuality } from "./qualitySteps";
import { ConfigLayerId, parseDefaults, resolveConfig } from "./resolveConfig";
import { ApplyMode, type ExperienceConfig, experienceConfigSchema, settingRegistry } from "./schema";
import { restartSettingsDiffer, settingPaths } from "./settingPaths";

// The settings a preset sets to the value the defaults already have.
function restatedDefaults(preset: unknown, base: unknown, path: readonly string[] = []): string[] {
	if (!isPlainObject(preset))
		return JSON.stringify(preset) === JSON.stringify(base) ? [path.join(".")] : [];
	return Object.entries(preset).flatMap(([key, value]) => restatedDefaults(value, getAtPath(base, [key]), [...path, key]));
}

// Placing plants is most of the work of building a chunk, and one of each kind reads the same settings as all of them.
const eagerWithFewPlants = withConfig(
	{ plants: Object.fromEntries(Object.values(PlantSpecies).map((species) => [species, { perChunk: 1 }])) },
	eagerWithPlants,
);

interface SettingReads {
	whileBuilding: Set<string>;
	inFrames: Set<string>;
	// Read during a frame through the configuration the simulation was built with, after it had been replaced.
	staleInFrames: Set<string>;
}

// Builds a simulation, then replaces its configuration with an equal new object, as any edit or quality step does,
// and drives it through travel and pauses as SimulationDriver does, which passes the field of view every frame.
function readsWhileRunning(): SettingReads {
	const reads: SettingReads = { whileBuilding: new Set(), inFrames: new Set(), staleInFrames: new Set() };
	let built = false;
	const first = watchReads(structuredClone(eagerWithFewPlants), (path) => (built ? reads.staleInFrames : reads.whileBuilding).add(path));
	const replacement = watchReads(structuredClone(eagerWithFewPlants), (path) => reads.inFrames.add(path));
	let current = first;
	const simulation = new Simulation(3, () => current);
	built = true;
	current = replacement;

	for (let i = 0; i < 4; i++)
		travelThenPause(simulation, 8, 8, () => simulation.setViewport(16 / 9, current.travel.fov));
	return reads;
}

const groups = Object.keys(experienceConfigSchema.shape) as (keyof ExperienceConfig)[];
const pathsThat = (mode: ApplyMode): Set<string> => new Set(settingPaths(mode, groups).map((path) => path.join(".")));

function createStore(developer?: unknown) {
	return new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false, developer });
}

describe("configuration files", () => {
	it("has defaults that satisfy the full schema", () => {
		expect(() => parseDefaults(defaults)).not.toThrow();
	});

	it.each(Object.values(QualityLevel))("has a valid %s quality preset", (level) => {
		const { issues } = resolveConfig({ [ConfigLayerId.Defaults]: defaults, [ConfigLayerId.Quality]: presets.quality[level] });

		expect(issues).toEqual([]);
	});

	it("treats the defaults as the high quality level, so the high preset overrides nothing", () => {
		expect(presets.quality.high).toEqual({});
	});

	it.each([QualityLevel.Low, QualityLevel.Medium])("restates no default in the %s quality preset", (level) => {
		expect(restatedDefaults(presets.quality[level], defaults)).toEqual([]);
	});

	it("has a valid reduced-motion preset", () => {
		const { issues } = resolveConfig({ [ConfigLayerId.Defaults]: defaults, [ConfigLayerId.ReducedMotion]: presets.reducedMotion });

		expect(issues).toEqual([]);
	});

	it("registers a range and an apply mode for every tunable number", () => {
		// A seed names a forest rather than tuning it.
		const notTunable = new Set(["world.seed"]);
		const unregistered: string[] = [];
		const visit = (schema: z.ZodType, path: string): void => {
			if (schema instanceof z.ZodObject) {
				for (const [key, child] of Object.entries<z.ZodType>(schema.shape))
					visit(child, path ? `${path}.${key}` : key);
			} else if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable || schema instanceof z.ZodDefault) {
				visit(schema.unwrap() as z.ZodType, path);
			} else if (schema instanceof z.ZodArray) {
				visit(schema.element as z.ZodType, `${path}[]`);
			} else if (schema instanceof z.ZodNumber && !notTunable.has(path)) {
				const meta = settingRegistry.get(schema);
				if (meta?.min === undefined || meta.max === undefined || !Object.values(ApplyMode).includes(meta.apply))
					unregistered.push(path);
			}
		};

		visit(experienceConfigSchema, "");

		expect(unregistered).toEqual([]);
		expect(settingRegistry.get(experienceConfigSchema.shape.discoveries.shape.anchorsPerChunk)?.apply).toBe(ApplyMode.Rebuild);
		expect(settingRegistry.get(experienceConfigSchema.shape.light.shape.expandRate)?.apply).toBe(ApplyMode.Live);
	});

	it("marks settings read once per forest as Restart and settings read every frame as Live", () => {
		const { quality, ui, postprocessing } = experienceConfigSchema.shape;

		expect(settingRegistry.get(quality.shape.adaptive)?.apply).toBe(ApplyMode.Restart);
		expect(settingRegistry.get(ui.shape.loadingMaxWait)?.apply).toBe(ApplyMode.Restart);
		expect(settingRegistry.get(postprocessing.shape.bloomEnabled)?.apply).toBe(ApplyMode.Live);
	});
});

describe("resolveConfig", () => {
	it("applies layers in stack order regardless of the order they are supplied", () => {
		const { config } = resolveConfig({
			[ConfigLayerId.Developer]: { spark: { distance: 9 } },
			[ConfigLayerId.Quality]: { spark: { distance: 6, minHeight: 0.5 } },
			[ConfigLayerId.Defaults]: defaults,
		});

		expect(config.spark.distance).toBe(9);
		expect(config.spark.minHeight).toBe(0.5);
	});

	it("puts the visitor's comfort settings over reduced motion and under the developer layer", () => {
		const { config } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.ReducedMotion]: { accessibility: { motionScale: 0.35, rideSpeed: 0.3 } },
			[ConfigLayerId.Comfort]: { accessibility: { easyMovement: true, rideSpeed: 0.4 } },
			[ConfigLayerId.Developer]: { accessibility: { rideSpeed: 0.8 } },
		});

		expect(config.accessibility).toMatchObject({ motionScale: 0.35, easyMovement: true, rideSpeed: 0.8 });
	});

	it("turns the Yowie off through the comfort layer when startling scenes are off", () => {
		const { config } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Comfort]: comfortLayer({ ...defaultComfort, startlingScenes: false }),
		});

		expect(config.discoveries.types[DiscoveryType.Yowie].enabled).toBe(false);
		expect(config.discoveries.types[DiscoveryType.BogongMoths].enabled).toBe(true);
	});

	it("ignores a layer it cannot repair, keeping the layer underneath, and reports it", () => {
		// Validation keeps reporting the same problem whatever the repair does, so the repair loop cannot progress.
		const marker = 123456;
		const safeParse = experienceConfigSchema.safeParse.bind(experienceConfigSchema);
		vi.spyOn(experienceConfigSchema, "safeParse").mockImplementation((value) => {
			const candidate = value as { world?: { seed?: unknown } };
			if (candidate.world?.seed !== marker)
				return safeParse(value);
			return {
				success: false,
				error: new z.ZodError([{ code: "custom", path: ["spark", "distance"], message: "Never valid.", input: value }]),
			} as ReturnType<typeof safeParse>;
		});

		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { world: { seed: marker }, spark: { minHeight: 0.5 } },
		});

		expect(config.spark.minHeight).toBe(defaults.spark.minHeight);
		expect(config.world.seed).toBe(defaults.world.seed);
		expect(issues).toContainEqual(expect.objectContaining({
			layer: ConfigLayerId.Developer,
			message: "The layer could not be repaired and was ignored.",
		}));
	});

	it("reverts an out-of-range value to the layer underneath and reports it", () => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { spark: { distance: 9999, minHeight: 0.5 } },
		});

		expect(config.spark.distance).toBe(defaults.spark.distance);
		expect(config.spark.minHeight).toBe(0.5);
		expect(issues).toEqual([expect.objectContaining({ layer: ConfigLayerId.Developer, path: "spark.distance" })]);
	});

	it("falls back on both values of a pair whose minimum exceeds its maximum", () => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { trees: { heightMax: 3, perChunk: 10 } },
		});

		expect(config.trees.heightMax).toBe(defaults.trees.heightMax);
		expect(config.trees.heightMin).toBe(defaults.trees.heightMin);
		expect(config.trees.perChunk).toBe(10);
		expect(issues.map((issue) => issue.path).sort()).toEqual(["trees.heightMax", "trees.heightMin"]);
	});

	it.each([
		["travel", { trackNear: 20, trackFar: 10 }],
		["travel", { trackInner: 0.9, trackOuter: 0.5 }],
		["movement", { stillFactor: 0.8, moveFactor: 0.5 }],
		["movement", { shortPause: 2, mediumPause: 1 }],
		["movement", { mediumPause: 4, longPause: 3.5 }],
		["light", { cueNearDistance: 35, cueFarDistance: 20 }],
		["light", { threatFullDistance: 12, threatDistance: 8 }],
		["discoveries", { foregroundDistance: 20, backgroundDistance: 10 }],
		["ambient", { eyeshineStartled: 1.3, eyeshineDarkStart: 1.05 }],
	])("falls back on an inverted %s pair %o", (group, values) => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { [group]: values },
		});

		const resolved = (config as unknown as Record<string, Record<string, number>>)[group];
		const original = (defaults as unknown as Record<string, Record<string, number>>)[group];
		for (const key of Object.keys(values))
			expect(resolved?.[key]).toBe(original?.[key]);
		expect(issues).toHaveLength(2);
	});

	it("falls back on a lowest frame rate that the longest counted frame keeps out of reach", () => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { quality: { severeFps: 5, lowerFps: 15, longestFrame: 0.05 } },
		});

		expect(config.quality.severeFps).toBe(5);
		expect(config.quality.lowerFps).toBe(defaults.quality.lowerFps);
		expect(config.quality.longestFrame).toBe(defaults.quality.longestFrame);
		expect(issues.map((issue) => issue.path).sort()).toEqual(["quality.longestFrame", "quality.lowerFps"]);
	});

	it("keeps the default texture size when a layer asks for one that was not built", () => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { quality: { textureSize: 2048 } },
		});

		expect(config.quality.textureSize).toBe(defaults.quality.textureSize);
		expect(issues).toEqual([expect.objectContaining({ path: "quality.textureSize" })]);
	});

	it("drops unknown keys and reports them", () => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: { spark: { glitter: true, distance: 5 } },
		});

		expect(config.spark.distance).toBe(5);
		expect(config.spark).not.toHaveProperty("glitter");
		expect(issues).toEqual([expect.objectContaining({ path: "spark.glitter", message: "Unknown setting." })]);
	});

	it("reports a __proto__ key as unknown and keeps the rest of the layer", () => {
		const layer: unknown = JSON.parse('{"__proto__": {"x": 1}, "spark": {"distance": 5}}');

		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: layer,
		});

		expect(config.spark.distance).toBe(5);
		expect(issues).toEqual([expect.objectContaining({ path: "__proto__", message: "Unknown setting." })]);
		expect(Object.getPrototypeOf(config)).toBe(Object.prototype);
	});

	it.each(["oops", null, 3, []])("ignores and reports a layer that is not an object: %j", (layer) => {
		const { config, issues } = resolveConfig({
			[ConfigLayerId.Defaults]: defaults,
			[ConfigLayerId.Developer]: layer,
		});

		expect(config).toEqual(parseDefaults(defaults));
		expect(issues).toEqual([expect.objectContaining({ layer: ConfigLayerId.Developer, message: "A configuration layer must be an object." })]);
	});

	it("rejects invalid defaults outright", () => {
		expect(() => resolveConfig({ [ConfigLayerId.Defaults]: { world: {} } })).toThrow(/default configuration is invalid/);
	});
});

describe("ConfigStore", () => {
	it("applies the quality preset for the chosen level", () => {
		const store = new ConfigStore({ defaults, quality: QualityLevel.Low, reducedMotion: false });

		expect(store.qualityLevel).toBe(QualityLevel.Low);
		expect(store.current.particles.count).toBe(presets.quality.low.particles.count);
	});

	it("says which quality preset a step applies, and tells subscribers", () => {
		const store = createStore();
		const levels: QualityLevel[] = [];
		store.api.subscribe((state) => levels.push(state.qualityLevel));

		store.setQuality(QualityLevel.Medium);

		expect(store.qualityLevel).toBe(QualityLevel.Medium);
		expect(store.current.particles.count).toBe(presets.quality.medium.particles.count);
		expect(levels).toEqual([QualityLevel.Medium]);
	});

	it("applies the reduced-motion layer above quality", () => {
		const store = new ConfigStore({ defaults, quality: QualityLevel.Low, reducedMotion: true });

		expect(store.current.accessibility.motionScale).toBe(presets.reducedMotion.accessibility.motionScale);
		expect(store.current.trail.maxPoints).toBe(presets.reducedMotion.trail.maxPoints);
	});

	it("keeps the texture size it started with when a quality step changes the other settings", () => {
		const store = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false });

		store.setQuality(QualityLevel.Low);

		expect(store.current.quality.textureSize).toBe(1024);
		expect(store.current.particles.count).toBe(presets.quality.low.particles.count);
	});

	it("reports the texture size the visit loaded rather than the quality preset's", () => {
		const store = new ConfigStore({ defaults, quality: QualityLevel.Low, reducedMotion: false, textureSize: 1024 });

		expect(store.current.quality.textureSize).toBe(1024);
	});

	it("lets a developer override change the texture size the visit loaded", () => {
		const developer = { quality: { textureSize: 512 } };

		const store = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false, developer, textureSize: 1024 });

		expect(store.current.quality.textureSize).toBe(512);
	});

	it("says whether the reduced-motion layer is applied", () => {
		const store = createStore();
		const before = store.reducedMotion;

		store.setReducedMotion(true);

		expect(before).toBe(false);
		expect(store.reducedMotion).toBe(true);
	});

	it("lets developer overrides win over every other layer", () => {
		const store = createStore({ particles: { count: 10 } });

		store.setReducedMotion(true);

		expect(store.current.particles.count).toBe(10);
	});

	it("reports each configuration issue once, however often the configuration changes", () => {
		const onIssues = vi.fn();
		const store = new ConfigStore({
			defaults,
			quality: QualityLevel.High,
			reducedMotion: false,
			developer: { spark: { distance: 9999 } },
			onIssues,
		});

		store.setQuality(QualityLevel.Low);
		store.setReducedMotion(true);

		expect(onIssues).toHaveBeenCalledTimes(1);
		expect(onIssues).toHaveBeenCalledWith([expect.objectContaining({ path: "spark.distance" })]);
	});

	it("does not report again an issue that the store it replaces already reported", () => {
		const onIssues = vi.fn();
		const developer = { spark: { distance: 9999 } };
		const first = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false, developer, onIssues });

		new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: true, developer, onIssues, reported: first.reported });

		expect(onIssues).toHaveBeenCalledTimes(1);
	});

	it("reports an issue again once it is forgotten for that setting, but not the issues of other settings", () => {
		const onIssues = vi.fn();
		const developer = { spark: { distance: 9999 }, trail: { lifetime: 9999 } };
		const store = new ConfigStore({ defaults, quality: QualityLevel.High, reducedMotion: false, developer, onIssues });
		onIssues.mockClear();

		store.forgetReported(ConfigLayerId.Developer, "spark.distance");
		store.setLayer(ConfigLayerId.Developer, { ...developer });

		expect(onIssues).toHaveBeenCalledOnce();
		expect(onIssues).toHaveBeenCalledWith([expect.objectContaining({ path: "spark.distance" })]);
	});

	it("does not resolve again when a layer is set to what it already holds", () => {
		const store = createStore();
		const before = store.current;

		store.setReducedMotion(false);

		expect(store.current).toBe(before);
	});

	it("notifies a subscriber of a rebuild key only when that key changes", () => {
		const store = createStore();
		const counts: number[] = [];
		store.api.subscribe((state, previous) => {
			if (state.config.particles.count !== previous.config.particles.count)
				counts.push(state.config.particles.count);
		});

		store.setLayer(ConfigLayerId.Developer, { light: { expandRate: 3 } });
		store.setLayer(ConfigLayerId.Developer, { light: { expandRate: 3 }, particles: { count: 500 } });

		expect(store.current.light.expandRate).toBe(3);
		expect(counts).toEqual([500]);
	});
});

describe("restartSettingsDiffer", () => {
	it("finds that the reduced-motion layer changes a setting the forest builds once", () => {
		const store = createStore();
		const before = store.current;

		store.setReducedMotion(true);

		expect(restartSettingsDiffer(before, store.current)).toBe(true);
	});

	it("ignores changes to live and rebuild settings", () => {
		const store = createStore();
		const before = store.current;

		store.setLayer(ConfigLayerId.Developer, { light: { expandRate: 3 }, particles: { count: 500 } });

		expect(restartSettingsDiffer(before, store.current)).toBe(false);
	});
});

describe("quality steps", () => {
	it("steps down and up one level at a time and stops at the ends", () => {
		expect(lowerQuality(QualityLevel.High)).toBe(QualityLevel.Medium);
		expect(lowerQuality(QualityLevel.Low)).toBe(QualityLevel.Low);
		expect(higherQuality(QualityLevel.Medium)).toBe(QualityLevel.High);
		expect(higherQuality(QualityLevel.High)).toBe(QualityLevel.High);
	});
});

describe("apply modes", () => {
	const live = pathsThat(ApplyMode.Live);
	const rebuild = pathsThat(ApplyMode.Rebuild);
	// TrailProfile and TerrainField copy their whole group when built, for its shape settings. The frame loop reads these
	// from the current configuration instead: Ground passes terrain to GroundGrid, and GroundMaterial passes singletrack
	// to TreadPattern, SignMaterial reads the markers' roughness, and SparkField the posts' torch share.
	const copiedButRenderedEveryFrame = [
		"singletrack.edgeLitter",
		"singletrack.edgeWander",
		"singletrack.lineDarkness",
		"singletrack.lineWander",
		"singletrack.lineWidth",
		"singletrack.markerPostTorchShare",
		"singletrack.markerRoughness",
		"singletrack.markerTorchShare",
		"singletrack.packedDarkness",
		"terrain.groundSink",
		"terrain.recentreDistance",
		"terrain.recentreFrames",
	];
	// GroundGrid compares it with the grid it built on every frame, and builds the grid again when it differs.
	const rebuiltByItsReader = ["terrain.gridResolution"];
	let reads: SettingReads;
	let subscribed: Set<string>;

	beforeAll(async () => {
		reads = readsWhileRunning();
		subscribed = new Set((await selectedSettings()).map((entry) => entry.slice(entry.indexOf(": ") + 2)));
	});

	it("reads again from the current configuration each Live setting the simulation reads when it is built", () => {
		const readWhileBuilding = [...reads.whileBuilding].filter((path) => live.has(path));
		const readOnlyWhileBuilding = readWhileBuilding.filter((path) => !reads.inFrames.has(path));

		expect(readWhileBuilding.length).toBeGreaterThan(readOnlyWhileBuilding.length);
		expect(readOnlyWhileBuilding.sort()).toEqual(copiedButRenderedEveryFrame);
	});

	it("never reads a Live or Rebuild setting in a frame from a configuration that has been replaced", () => {
		const stale = [...reads.staleInFrames].filter((path) => live.has(path) || rebuild.has(path));

		expect([...reads.inFrames].filter((path) => live.has(path)).length).toBeGreaterThan(0);
		expect(stale).toEqual([]);
	});

	it("rebuilds for each Rebuild setting, because a component subscribes to it or the simulation reads it every frame", () => {
		const neither = [...rebuild].filter((path) => !subscribed.has(path) && !reads.inFrames.has(path));

		expect(neither).toEqual(rebuiltByItsReader);
	});
});
