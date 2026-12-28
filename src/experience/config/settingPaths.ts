import { z } from "zod";
import { getAtPath } from "./deepMerge";
import { ApplyMode, type ExperienceConfig, experienceConfigSchema, settingRegistry } from "./schema";

function collect(schema: z.ZodObject, path: readonly string[], include: (setting: z.ZodType) => boolean, out: string[][]): void {
	const shape: Record<string, unknown> = schema.shape;
	for (const [key, child] of Object.entries(shape)) {
		if (child instanceof z.ZodObject)
			collect(child, [...path, key], include, out);
		else if (child instanceof z.ZodType && include(child))
			out.push([...path, key]);
	}
}

// The path to every setting in the given groups that applies in the given way.
export function settingPaths(mode: ApplyMode, groups: readonly (keyof ExperienceConfig)[]): readonly (readonly string[])[] {
	const out: string[][] = [];
	const appliesSo = (setting: z.ZodType): boolean => settingRegistry.get(setting)?.apply === mode;
	for (const group of groups)
		collect(experienceConfigSchema.shape[group], [group], appliesSo, out);
	return out;
}

const restartKeys = settingPaths(ApplyMode.Restart, Object.keys(experienceConfigSchema.shape) as (keyof ExperienceConfig)[]);

// Whether two resolved configurations differ in a setting the running forest builds only once.
export function restartSettingsDiffer(before: ExperienceConfig, after: ExperienceConfig): boolean {
	return restartKeys.some((path) => JSON.stringify(getAtPath(before, path)) !== JSON.stringify(getAtPath(after, path)));
}
