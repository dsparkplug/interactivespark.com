import { readFile } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import type { Plugin } from "vite";

const codeSpan = /`([^`]+)`/g;
const firstCodeSpan = /`([^`]+)`/;
// A cell ends at a pipe that is not escaped with a backslash.
const cellBoundary = /(?<!\\)\|/;
const repeatedSettingsPrefix = /`([\w.]+)\.<name>`/;
const bulletNames = /^- ((?:\*\*`\w+`\*\*(?: and )?)+)/;

function plainText(markdown: string): string {
	return markdown
		.replace(/\\\|/g, "|")
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/\*\*/g, "")
		.replace(/`/g, "")
		.trim();
}

function codeNames(markdown: string): string[] {
	return [...markdown.matchAll(codeSpan)].map((match) => match[1] ?? "");
}

function tableCells(line: string): string[] {
	return line.trim().split(cellBoundary).slice(1, -1).map((cell) => cell.trim());
}

// "`trees.heightMin` / `heightMax` ⟳" names two settings, the second in the first one's group. Other code in the
// cell, such as a note in brackets, is not a name.
function settingNames(cell: string): string[] {
	return cell.split("/").map((part) => firstCodeSpan.exec(part)?.[1]).filter((name) => name !== undefined);
}

// Reads every setting's description from the settings guide, keyed by its dotted path. Settings repeated under each
// name of a group, such as each discovery species, are keyed with "*" in place of the name. A setting described twice
// fails the build, since one of the two descriptions would be shown for the other.
export function parseSettingDescriptions(guide: string): Record<string, string> {
	const descriptions: Record<string, string> = {};
	const describe = (key: string, description: string): void => {
		if (Object.hasOwn(descriptions, key))
			throw new Error(`The settings guide describes ${key} more than once.`);
		descriptions[key] = description;
	};
	let describedTable = false;
	let repeatedPrefix: string | null = null;

	for (const rawLine of guide.split("\n")) {
		const line = rawLine.trim();
		if (line.startsWith("#"))
			repeatedPrefix = null;
		if (!line.startsWith("|"))
			describedTable = false;
		if (/^\|\s*Setting\s*\|/.test(line))
			describedTable = tableCells(line).at(-1) === "Description";

		const repeated = repeatedSettingsPrefix.exec(line);
		if (repeated)
			repeatedPrefix = `${repeated[1]}.*`;

		if (describedTable && /^\|\s*`/.test(line)) {
			const cells = tableCells(line);
			const [first, ...siblings] = settingNames(cells[0] ?? "");
			if (!first)
				continue;

			const group = first.slice(0, first.lastIndexOf(".") + 1);
			const description = plainText(cells.at(-1) ?? "");
			for (const key of [first, ...siblings.map((sibling) => group + sibling)])
				describe(key, description);
			continue;
		}

		const bullet = bulletNames.exec(line);
		if (repeatedPrefix && bullet) {
			const description = plainText(line.slice(2));
			for (const name of codeNames(bullet[1] ?? ""))
				describe(`${repeatedPrefix}.${name}`, description);
		}
	}
	return descriptions;
}

const settingDescriptionsModule = "virtual:setting-descriptions";
const resolvedId = `\0${settingDescriptionsModule}`;
const guidePath = fileURLToPath(new URL("../docs/guides/SETTINGS.md", import.meta.url));

// The tuning panel shows each setting's description from the settings guide. Parsing the guide here ships only the
// descriptions, rather than the whole guide, to anyone who opens the panel with ?debug.
export function settingDescriptions(): Plugin {
	return {
		name: "setting-descriptions",
		resolveId(id) {
			return id === settingDescriptionsModule ? resolvedId : undefined;
		},
		async load(id) {
			if (id !== resolvedId)
				return undefined;

			this.addWatchFile(guidePath);
			const descriptions = parseSettingDescriptions(await readFile(guidePath, "utf8"));
			return `export default ${JSON.stringify(descriptions)};`;
		},
	};
}
