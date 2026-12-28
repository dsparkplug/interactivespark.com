import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");

function readJson(file: string): unknown {
	return JSON.parse(readFileSync(path.join(root, file), "utf8"));
}

// A command may chain several steps, and node may take flags before the script.
function nodeRunScripts(commands: Record<string, string>): string[] {
	return Object.values(commands)
		.flatMap((command) => command.split(/&&|\|\||[;|]/))
		.filter((step) => /^\s*node\s/.test(step))
		.flatMap((step) => [...step.matchAll(/\s(?:\.\/)?(scripts\/\S+\.mjs)/g)].map((match) => match[1] ?? ""))
		.sort();
}

function packageScripts(): string[] {
	const { scripts } = readJson("package.json") as { scripts: Record<string, string> };
	return nodeRunScripts(scripts);
}

function relativeSpecifiers(source: string): string[] {
	return [...source.matchAll(/\b(?:import|export)\s*(?:[^"';]*?\bfrom\s*)?\(?\s*"(\.[^"]*)"/g)].map((match) => match[1] ?? "");
}

// Node resolves a relative import only by its full file name. The TypeScript modules' own imports are checked by
// tsconfig.node-scripts.json, so only scripts are followed.
function unresolvedImports(script: string, seen = new Set<string>()): string[] {
	if (seen.has(script))
		return [];

	seen.add(script);
	return relativeSpecifiers(readFileSync(path.join(root, script), "utf8")).flatMap((specifier) => {
		const target = path.posix.join(path.posix.dirname(script), specifier);
		if (path.posix.extname(target) === "" || !existsSync(path.join(root, target)))
			return [`${script}: ${specifier}`];
		return target.endsWith(".mjs") ? unresolvedImports(target, seen) : [];
	});
}

describe("tsconfig.node-scripts.json", () => {
	it("covers exactly the scripts that package.json runs with node", () => {
		const { include } = readJson("tsconfig.node-scripts.json") as { include: string[] };

		expect([...include].sort()).toEqual(packageScripts());
	});
});

describe("Scripts run by node", () => {
	it("are found in chained commands and after node's own flags, but not when another program runs them", () => {
		const commands = {
			chained: "bun run lint && node --max-old-space-size=4096 ./scripts/first.mjs --force; node scripts/second.mjs",
			bun: "bun scripts/deploy.mjs",
		};

		expect(nodeRunScripts(commands)).toEqual(["scripts/first.mjs", "scripts/second.mjs"]);
	});

	it("have their relative imports found in every form", () => {
		const source = [
			"import { a } from \"../build/a.ts\";",
			"import {\n\tb,\n\tc,\n} from \"./b\";",
			"import \"./side-effect.mjs\";",
			"export { d } from \"./d.mjs\";",
			"const e = await import(\"./e.mjs\");",
			"import path from \"node:path\";",
			"// Node cannot import a TypeScript enum, so a script reads it from the source.",
		].join("\n");

		expect(relativeSpecifiers(source)).toEqual(["../build/a.ts", "./b", "./side-effect.mjs", "./d.mjs", "./e.mjs"]);
	});

	it("import each relative module by its full file name, which TypeScript does not check in a script", () => {
		const scripts = packageScripts();

		expect(scripts.length).toBeGreaterThan(0);
		expect(scripts.flatMap((script) => unresolvedImports(script))).toEqual([]);
	});
});
