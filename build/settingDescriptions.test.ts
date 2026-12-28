import { describe, expect, it } from "vitest";
import { describeSetting } from "../src/experience/dev/describeSetting.ts";
import { parseSettingDescriptions } from "./settingDescriptions.ts";

const guide = `## Forest

| Setting | Default | Range | Description |
|---|---|---|---|
| \`trees.perChunk\` ⟳ | 30 | 0–200 | Trees per chunk. See [Presets](#presets). |
| \`trees.heightMin\` / \`heightMax\` ⟳ | 8 / 16 | 1–40 | Tree height in **metres**. |
| \`ambient.eyeshineDarkStart\` / \`eyeshineDarkEnd\` | 1.25 / 3 | 1–6 | Where eyes appear, beyond \`reveal.radius\`. |

| Setting | Low | High |
|---|---|---|
| \`trees.perChunk\` | 10 | 30 |

### Per species

Each species has the same settings under \`discoveries.types.<name>\`:

- **\`weight\`** sets how common it is.
- **\`scaleMin\`** and **\`scaleMax\`** vary the size, up to \`footprint\`.
`;

describe("parseSettingDescriptions", () => {
	it("reads each setting's description as plain text", () => {
		const descriptions = parseSettingDescriptions(guide);

		expect(descriptions["trees.perChunk"]).toBe("Trees per chunk. See Presets.");
		expect(descriptions["ambient.eyeshineDarkStart"]).toBe("Where eyes appear, beyond reveal.radius.");
	});

	it("gives both settings of a pair the same description", () => {
		const descriptions = parseSettingDescriptions(guide);

		expect(descriptions["trees.heightMax"]).toBe("Tree height in metres.");
		expect(descriptions["ambient.eyeshineDarkEnd"]).toBe("Where eyes appear, beyond reveal.radius.");
	});

	it("takes the names either side of a slash, and not other code in the first cell", () => {
		const descriptions = parseSettingDescriptions(`| Setting | Description |
|---|---|
| \`reveal.radius\` (see \`reveal.lead\`) | Reach. |`);

		expect(Object.keys(descriptions)).toEqual(["reveal.radius"]);
	});

	it("keeps a pipe escaped in a description and reads a table that is indented", () => {
		const descriptions = parseSettingDescriptions(`  |Setting | Description |
  |---|---|
  | \`spark.distance\` | Metres \\| ahead. |`);

		expect(descriptions["spark.distance"]).toBe("Metres | ahead.");
	});

	it("refuses a setting described twice", () => {
		const twice = `| Setting | Description |
|---|---|
| \`spark.distance\` | One. |
| \`spark.distance\` | Two. |`;

		expect(() => parseSettingDescriptions(twice)).toThrow("The settings guide describes spark.distance more than once.");
	});

	it("describes a setting repeated under each name of a group whatever the name", () => {
		const descriptions = parseSettingDescriptions(guide);

		expect(describeSetting(descriptions, ["discoveries", "types", "koala", "weight"])).toBe("weight sets how common it is.");
		expect(describeSetting(descriptions, ["discoveries", "types", "tent", "scaleMax"])).toBe("scaleMin and scaleMax vary the size, up to footprint.");
		expect(descriptions["discoveries.types.*.footprint"]).toBeUndefined();
	});
});
