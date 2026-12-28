import { describe, expect, it } from "vitest";
import type { ExperienceConfig } from "../experience/config/schema";
import { selectedSettings, type SourceFiles } from "./configSources";

function component(selector: string, imports = ""): string {
	return `${imports}\nexport function Part({ config }) {\n\tconst value = useConfigSelector(config, ${selector});\n}\n`;
}

function filesWith(source: string, helpers: Record<string, unknown> = {}): SourceFiles {
	return {
		sources: { "/src/Part.tsx": source },
		modules: { "/src/helpers.ts": () => Promise.resolve(helpers) },
	};
}

async function settingsOf(files: SourceFiles): Promise<string[]> {
	return (await selectedSettings(files)).map((entry) => entry.slice("/src/Part.tsx: ".length));
}

describe("selectedSettings", () => {
	it("records each setting a selector reads", async () => {
		const files = filesWith(component("(current) => current.trees.perChunk * 2"));

		expect(await settingsOf(files)).toEqual(["trees", "trees.perChunk"]);
	});

	it("records every setting in a group that a selector returns whole", async () => {
		const files = filesWith(component("(current) => current.singletrack"));

		expect(await settingsOf(files)).toEqual(expect.arrayContaining(["singletrack.width", "singletrack.edgeSoftness", "singletrack.shoulder"]));
	});

	it("records every setting in a group that an imported helper returns", async () => {
		const trackOf = (config: ExperienceConfig): unknown => ({ track: config.singletrack });
		const files = filesWith(component("(current) => trackOf(current)", "import { trackOf } from \"./helpers\";"), { trackOf });

		expect(await settingsOf(files)).toEqual(expect.arrayContaining(["singletrack.width", "singletrack.shoulder"]));
	});

	it("runs an imported helper rather than a global of the same name", async () => {
		const crypto = (trees: ExperienceConfig["trees"]): number => trees.perChunk;
		const files = filesWith(component("(current) => crypto(current.trees)", "import { crypto } from \"@/helpers\";"), { crypto });

		expect(await settingsOf(files)).toEqual(["trees", "trees.perChunk"]);
	});

	it("runs a global that the file does not import", async () => {
		const files = filesWith(component("(current) => Math.max(current.trees.perChunk, 1)"));

		expect(await settingsOf(files)).toEqual(["trees", "trees.perChunk"]);
	});

	it("refuses a selector that uses a name it neither imports nor finds as a global", async () => {
		const files = filesWith(component("(current) => scale * current.trees.perChunk"));

		await expect(selectedSettings(files)).rejects.toThrow("/src/Part.tsx: the selector uses scale, which is not imported from a module in src/.");
	});
});
