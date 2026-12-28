import settingDescriptions from "virtual:setting-descriptions";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { defaultConfig, withConfig } from "../../test/configs";
import { ApplyMode, experienceConfigSchema } from "../config/schema";
import { buildTuningSchema, type SettingChange } from "./buildTuningSchema";
import { describeSetting } from "./describeSetting";

interface Input {
	label: string;
	hint?: string;
	onChange: (value: unknown, path: string, context: { initial: boolean }) => void;
}

interface FolderInput {
	schema: Record<string, Input | FolderInput>;
}

function build(onChange: SettingChange = vi.fn(), descriptions: Readonly<Record<string, string>> = {}): Record<string, unknown> {
	return buildTuningSchema(experienceConfigSchema, { config: defaultConfig, defaults: defaultConfig, descriptions, onChange });
}

function settingKeys(schema: z.ZodObject, path: readonly string[] = []): string[] {
	return Object.entries(schema.shape as Record<string, unknown>).flatMap(([key, child]) => (
		child instanceof z.ZodObject ? settingKeys(child, [...path, key]) : [[...path, key].join(".")]
	));
}

function inputs(schema: Record<string, unknown>): [string, Input][] {
	return Object.entries(schema).flatMap(([key, entry]): [string, Input][] => {
		if (entry && typeof entry === "object" && "schema" in entry)
			return inputs((entry as FolderInput).schema);
		return [[key, entry as Input]];
	});
}

describe("buildTuningSchema", () => {
	it("marks each setting with how it applies and reports that mode with a change", () => {
		const onChange = vi.fn();
		const terrain = (build(onChange)["terrain"] as FolderInput).schema as Record<string, Input>;

		terrain["terrain_amplitude"]?.onChange(3, "", { initial: false });

		expect(terrain["terrain_amplitude"]?.label).toBe("amplitude ↻");
		expect(terrain["terrain_gridSize"]?.label).toBe("gridSize ⟳");
		expect(terrain["terrain_recentreDistance"]?.label).toBe("recentreDistance");
		expect(onChange).toHaveBeenCalledWith(["terrain", "amplitude"], 3, ApplyMode.Restart);
	});

	it("offers only the built texture sizes", () => {
		const quality = (build()["quality"] as { schema: Record<string, { options?: unknown }> }).schema;

		expect(quality["quality_textureSize"]?.options).toEqual([512, 1024]);
	});

	it("finds a description in the settings guide for every setting in the panel", () => {
		const schema = build();

		const undescribed = inputs(schema)
			.map(([key]) => key.split("_"))
			.filter((path) => describeSetting(settingDescriptions, path) === undefined)
			.map((path) => path.join("."));

		expect(undescribed).toEqual([]);
	});

	// The music settings in music.json are described in the guide too, without a group, and are not in this schema.
	it("takes descriptions from the settings guide only for settings that exist", () => {
		const settings = settingKeys(experienceConfigSchema);
		const repeated = settings.map((key) => key.replace(/\.\w+(\.\w+)$/, ".*$1"));
		const known = new Set([...settings, ...repeated]);

		const unknown = Object.keys(settingDescriptions).filter((key) => key.includes(".") && !known.has(key));

		expect(unknown).toEqual([]);
	});

	it("starts each hint with the setting's name and ends it with its default", () => {
		const light = (build(vi.fn(), { "light.beamIntensity": "Brightness of the beam." })["light"] as FolderInput).schema;
		const glowRadius = (light["light_glowRadius"] as FolderInput).schema as Record<string, Input>;

		expect((light["light_beamIntensity"] as Input).hint).toBe(`beamIntensity: Brightness of the beam. (default: ${defaultConfig.light.beamIntensity})`);
		expect(glowRadius["light_glowRadius_moving"]?.hint).toBe(`glowRadius.moving (default: ${defaultConfig.light.glowRadius.moving})`);
	});

	it("adds the value the presets give to a hint where it differs from the default", () => {
		const presets = withConfig({ particles: { count: 900 } });
		const context = { config: presets, defaults: defaultConfig, presetDefaults: presets, descriptions: {}, onChange: vi.fn() };
		const schema = buildTuningSchema(experienceConfigSchema, context);
		const particles = (schema["particles"] as FolderInput).schema as Record<string, Input>;

		expect(particles["particles_count"]?.hint).toBe(`count (default: ${defaultConfig.particles.count}; 900 with the presets in effect)`);
		expect(particles["particles_flowSpeed"]?.hint).toBe(`flowSpeed (default: ${defaultConfig.particles.flowSpeed})`);
	});

	it("lists groups and the settings in each group in alphabetical order", () => {
		const schema = build();
		const light = (schema["light"] as FolderInput).schema;
		const sorted = (keys: string[]): string[] => [...keys].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

		expect(Object.keys(schema)).toEqual(sorted(Object.keys(schema)));
		expect(Object.keys(light)).toEqual(sorted(Object.keys(light)));
	});
});
