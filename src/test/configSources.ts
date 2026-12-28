import type { ExperienceConfig } from "../experience/config/schema";
import { defaultConfig } from "./configs";
import { watchReads } from "./watchReads";

// Source files and their modules, keyed by path from the project root.
export interface SourceFiles {
	sources: Record<string, string>;
	modules: Record<string, () => Promise<unknown>>;
}

// The app's files, without tests. Vite needs the patterns written out in each call.
const appFiles: SourceFiles = {
	sources: import.meta.glob(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/test/**"], {
		query: "?raw",
		import: "default",
		eager: true,
	}),
	modules: import.meta.glob(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/test/**"]),
};

interface SelectorSource {
	file: string;
	parameter: string;
	body: string;
}

interface Binding {
	module: string | undefined;
	name: string;
}

const selectorStart = /useConfigSelector\(\s*\w+,\s*\((\w+)\)\s*=>\s*/y;
const namedImports = /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*"([^"]+)"/g;
const identifiers = /(?<![\w$.])[A-Za-z_$][\w$]*/g;
const keywords = new Set(["true", "false", "null", "typeof", "void", "new", "in", "instanceof"]);

// The body runs from the arrow to the comma or bracket that closes the call.
function selectorBody(source: string, start: number): string {
	let depth = 0;
	for (let i = start; i < source.length; i++) {
		const character = source[i];
		if (character === "(" || character === "[" || character === "{") {
			depth++;
		} else if (character === ")" || character === "]" || character === "}") {
			if (depth === 0)
				return source.slice(start, i).trim();

			depth--;
		} else if (character === "," && depth === 0) {
			return source.slice(start, i).trim();
		}
	}
	return source.slice(start).trim();
}

function selectorSources(sources: SourceFiles["sources"]): SelectorSource[] {
	const found: SelectorSource[] = [];
	for (const [file, source] of Object.entries(sources)) {
		for (const call of source.matchAll(/useConfigSelector\(/g)) {
			selectorStart.lastIndex = call.index;
			const start = selectorStart.exec(source);
			if (!start || source[selectorStart.lastIndex] === "{")
				throw new Error(`${file}: give useConfigSelector an arrow function that returns an expression, so the guards can run it.`);

			found.push({ file, parameter: start[1] ?? "", body: selectorBody(source, selectorStart.lastIndex) });
		}
	}
	return found;
}

function modulePath(file: string, specifier: string, modules: SourceFiles["modules"]): string | undefined {
	let base: string;
	if (specifier.startsWith("@/"))
		base = `/src/${specifier.slice(2)}`;
	else if (specifier.startsWith("."))
		base = new URL(specifier, `file://${file}`).pathname;
	else
		return undefined;
	return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((path) => path in modules);
}

function importedBindings(file: string, { sources, modules }: SourceFiles): Map<string, Binding> {
	const bindings = new Map<string, Binding>();
	for (const [, names = "", specifier = ""] of (sources[file] ?? "").matchAll(namedImports)) {
		for (const part of names.split(",")) {
			const [name = "", local = name] = part.replace(/^\s*type\s+/, "").split(/\s+as\s+/).map((word) => word.trim());
			if (name)
				bindings.set(local, { module: modulePath(file, specifier, modules), name });
		}
	}
	return bindings;
}

// Builds the selector from its source, with the helpers its file imports, so a test runs exactly what the app runs.
// An import takes precedence over a global of the same name, as it does in the file.
async function compile(selector: SelectorSource, files: SourceFiles): Promise<(config: ExperienceConfig) => unknown> {
	const bindings = importedBindings(selector.file, files);
	const names = [...new Set(selector.body.match(identifiers))]
		.filter((name) => name !== selector.parameter && !keywords.has(name) && (bindings.has(name) || !(name in globalThis)));
	const values = await Promise.all(names.map(async (name) => {
		const binding = bindings.get(name);
		const load = binding?.module === undefined ? undefined : files.modules[binding.module];
		if (!binding || !load)
			throw new Error(`${selector.file}: the selector uses ${name}, which is not imported from a module in src/.`);

		const module = await load() as Record<string, unknown>;
		return module[binding.name];
	}));
	// eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the selector's own source text, from the app's files
	const select = new Function(selector.parameter, ...names, `return (${selector.body});`) as (...args: unknown[]) => unknown;
	return (config) => select(config, ...values);
}

// useShallow compares each field of a selector's result, so a result that holds part of the configuration depends on
// every setting under it. Reading them all through the watched configuration records them.
function readEverything(value: unknown, seen = new Set<object>()): void {
	if (typeof value !== "object" || value === null || seen.has(value))
		return;

	seen.add(value);
	for (const child of Object.values(value))
		readEverything(child, seen);
}

// The configuration paths each useConfigSelector call in the app reads when it runs on the defaults, as
// "file: group.key". Groups read on the way to a setting are listed too.
export async function selectedSettings(files: SourceFiles = appFiles): Promise<string[]> {
	const found = new Set<string>();
	for (const selector of selectorSources(files.sources)) {
		const select = await compile(selector, files);
		readEverything(select(watchReads(defaultConfig, (path) => found.add(`${selector.file}: ${path}`))));
	}
	return [...found];
}
