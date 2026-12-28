import { folder } from "leva";
import { z } from "zod";
import { getAtPath } from "../config/deepMerge";
import { ApplyMode, type ExperienceConfig, settingRegistry } from "../config/schema";
import { describeSetting } from "./describeSetting";

// leva does not export its schema type from the package root.
export type Schema = Parameters<typeof folder>[0];

export type SettingChange = (path: readonly string[], value: unknown, apply: ApplyMode) => void;

interface ChangeContext {
	initial: boolean;
}

export interface BuildContext {
	config: ExperienceConfig;
	// The values in experience.json, shown in each hint so a change can be put back.
	defaults: unknown;
	// The defaults with the quality and reduced-motion presets applied, shown as well where a preset changes a value.
	presetDefaults?: unknown;
	descriptions: Readonly<Record<string, string>>;
	onChange: SettingChange;
	// Told the path of each setting that gets a control, with the key its control is known by.
	onControl?: (key: string, path: readonly string[]) => void;
}

const hiddenGroups = new Set(["world"]);

const applyMarks: Record<ApplyMode, string> = {
	[ApplyMode.Live]: "",
	[ApplyMode.Rebuild]: " ⟳",
	[ApplyMode.Restart]: " ↻",
};

function inputKey(path: readonly string[]): string {
	return path.join("_");
}

function byName([a]: [string, unknown], [b]: [string, unknown]): number {
	return a.localeCompare(b, "en", { sensitivity: "base" });
}

function sortedEntries(schema: z.ZodObject): [string, unknown][] {
	const shape: Record<string, unknown> = schema.shape;
	return Object.entries(shape).sort(byName);
}

function isShown(value: unknown): value is number | boolean | string {
	return typeof value === "number" || typeof value === "boolean" || typeof value === "string";
}

// The setting's name within its group, its description from the settings guide and its default.
function hintFor(path: readonly string[], { defaults, presetDefaults, descriptions }: BuildContext): string {
	const name = path.slice(1).join(".");
	const description = describeSetting(descriptions, path);
	const fallback = getAtPath(defaults, path);
	const preset = presetDefaults === undefined ? fallback : getAtPath(presetDefaults, path);
	const presetNote = isShown(preset) && preset !== fallback ? `; ${String(preset)} with the presets in effect` : "";
	const suffix = isShown(fallback) ? ` (default: ${String(fallback)}${presetNote})` : "";
	return description === undefined ? `${name}${suffix}` : `${name}: ${description}${suffix}`;
}

function leafInput(schema: z.ZodType, path: readonly string[], context: BuildContext): Schema[string] | null {
	const { config, onChange } = context;
	const value = getAtPath(config, path);
	const label = path[path.length - 1] ?? "";
	const meta = settingRegistry.get(schema);
	const apply = meta?.apply ?? ApplyMode.Live;
	const handleChange = (next: unknown, _path: string, change: ChangeContext): void => {
		if (!change.initial)
			onChange(path, next, apply);
	};
	const common = { label: `${label}${applyMarks[apply]}`, hint: hintFor(path, context), onChange: handleChange };

	if (schema instanceof z.ZodNumber && typeof value === "number")
		return { value, min: meta?.min, max: meta?.max, step: meta?.step, ...common };
	if (schema instanceof z.ZodBoolean && typeof value === "boolean")
		return { value, ...common };
	if (schema instanceof z.ZodString && typeof value === "string")
		return { value, ...common };
	if (schema instanceof z.ZodLiteral && typeof value === "number")
		return { value, options: [...schema.values].filter((option) => typeof option === "number"), ...common };
	return null;
}

function objectSchema(schema: z.ZodObject, path: readonly string[], context: BuildContext): Schema {
	const result: Schema = {};
	for (const [key, child] of sortedEntries(schema)) {
		if (!(child instanceof z.ZodType))
			continue;

		const childPath = [...path, key];
		if (child instanceof z.ZodObject) {
			result[inputKey(childPath)] = folder(objectSchema(child, childPath, context), { collapsed: true });
			continue;
		}

		const input = leafInput(child, childPath, context);
		if (!input)
			continue;

		result[inputKey(childPath)] = input;
		context.onControl?.(inputKey(childPath), childPath);
	}
	return result;
}

// Builds a leva panel from the configuration schema, so every setting is tunable without hand-written controls.
// Groups and settings are in alphabetical order. Settings marked ⟳ rebuild part of the scene when changed, and settings
// marked ↻ restart the forest. Each hint gives the setting's name, its description from the settings guide and its
// default.
export function buildTuningSchema(schema: z.ZodObject, context: BuildContext): Schema {
	const result: Schema = {};
	for (const [group, child] of sortedEntries(schema)) {
		if (hiddenGroups.has(group) || !(child instanceof z.ZodObject))
			continue;

		result[group] = folder(objectSchema(child, [group], context), { collapsed: true });
	}
	return result;
}
