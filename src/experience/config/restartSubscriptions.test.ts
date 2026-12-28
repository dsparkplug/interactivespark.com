import { beforeAll, describe, expect, it } from "vitest";
import { selectedSettings } from "../../test/configSources";
import { isPlainObject } from "./deepMerge";
import presets from "./presets.json";
import { ApplyMode, type ExperienceConfig, experienceConfigSchema } from "./schema";
import { settingPaths } from "./settingPaths";

const groups = Object.keys(experienceConfigSchema.shape) as (keyof ExperienceConfig)[];
const restartPaths = new Set(settingPaths(ApplyMode.Restart, groups).map((path) => path.join(".")));

function setPaths(layer: unknown, path: readonly string[] = []): string[] {
	if (!isPlainObject(layer))
		return [path.join(".")];
	return Object.entries(layer).flatMap(([key, value]) => setPaths(value, [...path, key]));
}

describe("Restart settings", () => {
	let selected: string[];

	beforeAll(async () => {
		selected = await selectedSettings();
	});

	it("finds the settings components subscribe to, including those a helper reads", () => {
		expect(selected).toContain("/src/experience/environment/Forest.tsx: trees.perChunk");
		expect(selected).toContain("/src/experience/environment/Forest.tsx: singletrack.treadRocksPerChunk");
	});

	it("are read once rather than subscribed to, since changing one restarts the forest", () => {
		const subscribed = selected.filter((entry) => restartPaths.has(entry.slice(entry.indexOf(": ") + 2)));

		expect(subscribed).toEqual([]);
	});

	it("are left alone by the quality presets, apart from the texture size the visit loads once", () => {
		const changed = Object.values(presets.quality).flatMap((preset) => setPaths(preset)).filter((path) => restartPaths.has(path));

		expect([...new Set(changed)]).toEqual(["quality.textureSize"]);
	});
});
