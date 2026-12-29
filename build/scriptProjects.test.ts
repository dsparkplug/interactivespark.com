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
		.flatMap((step) => [...step.matchAll(/\s(?:\.\/)?(scripts\/\S+\.ts)/g)].map((match) => match[1] ?? ""))
		.sort();
}

function packageScripts(): string[] {
	const { scripts } = readJson("package.json") as { scripts: Record<string, string> };
	return nodeRunScripts(scripts);
}

function relativeSpecifiers(source: string): string[] {
	return [...source.matchAll(/\b(?:import|export)\s*(?:[^"';]*?\bfrom\s*)?\(?\s*"(\.[^"]*)"/g)].map((match) => match[1] ?? "");
}

// Node drops an import of types alone, so it never looks for the file.
function runtimeImports(script: string): string[] {
	const source = readFileSync(path.join(root, script), "utf8").replace(/^import type .*$/gm, "");
	return relativeSpecifiers(source).map((specifier) => path.posix.join(path.posix.dirname(script), specifier));
}

// The script and every other script it imports.
function scriptFamily(script: string, seen = new Set<string>()): string[] {
	if (!seen.has(script) && existsSync(path.join(root, script))) {
		seen.add(script);
		runtimeImports(script).filter((file) => file.startsWith("scripts/")).forEach((file) => scriptFamily(file, seen));
	}
	return [...seen];
}

// Reading the page's test hook brings in the forest's types, which Node's own rules do not allow. For a script that does
// so, the project covers the modules it imports instead.
const pageScript = "scripts/forestBrowser.ts";

function nodeProjectFiles(script: string): string[] {
	const family = scriptFamily(script);
	if (!family.includes(pageScript))
		return [script];
	return family.flatMap(runtimeImports).filter((file) => !file.startsWith("scripts/"));
}

describe("tsconfig.node-scripts.json", () => {
	it("covers every script that package.json runs with node, or the modules of one that reads the page", () => {
		const { include } = readJson("tsconfig.node-scripts.json") as { include: string[] };

		expect([...include].sort()).toEqual([...new Set(packageScripts().flatMap(nodeProjectFiles))].sort());
	});
});

describe("Scripts run by node", () => {
	it("are found in chained commands and after node's own flags, but not when another program runs them", () => {
		const commands = {
			chained: "bun run lint && node --max-old-space-size=4096 ./scripts/first.ts --force; node scripts/second.ts",
			bun: "bun scripts/deploy.ts",
		};

		expect(nodeRunScripts(commands)).toEqual(["scripts/first.ts", "scripts/second.ts"]);
	});

	it("have their relative imports found in every form", () => {
		const source = [
			"import { a } from \"../build/a.ts\";",
			"import {\n\tb,\n\tc,\n} from \"./b\";",
			"import \"./side-effect.ts\";",
			"export { d } from \"./d.ts\";",
			"const e = await import(\"./e.ts\");",
			"import path from \"node:path\";",
			"// Node cannot import a TypeScript enum, so a script reads it from the source.",
		].join("\n");

		expect(relativeSpecifiers(source)).toEqual(["../build/a.ts", "./b", "./side-effect.ts", "./d.ts", "./e.ts"]);
	});

	it("import each relative module by its full file name, as Node needs", () => {
		const scripts = packageScripts();

		expect(scripts.length).toBeGreaterThan(0);
		const imports = scripts.flatMap((script) => scriptFamily(script)).flatMap(runtimeImports);
		expect(imports).not.toEqual([]);
		expect(imports.filter((file) => path.posix.extname(file) === "" || !existsSync(path.join(root, file)))).toEqual([]);
	});
});
