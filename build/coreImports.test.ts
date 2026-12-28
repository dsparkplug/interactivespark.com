import { existsSync, globSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const builtOnThree = ["src/experience/shared/InstancedChunkLayer.ts", "src/experience/shared/colour.ts"];

function toPosix(file: string): string {
	return file.replaceAll("\\", "/");
}

function coreFiles(): string[] {
	return globSync("src/experience/{simulation,procedural,shared}/**/*.ts", { cwd: root })
		.map(toPosix)
		.filter((file) => !file.endsWith(".test.ts") && !builtOnThree.includes(file));
}

// Every module the source loads when it runs. Only a whole `import type` or `export type` is erased, because
// verbatimModuleSyntax keeps the import of a module whose names are all types.
function runtimeSpecifiers(source: string): string[] {
	const specifiers: string[] = [];
	const visit = (node: ts.Node): void => {
		const erased = (ts.isImportDeclaration(node) && node.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword)
			|| (ts.isExportDeclaration(node) && node.isTypeOnly);
		const module = ts.isImportDeclaration(node) || ts.isExportDeclaration(node) ? node.moduleSpecifier : undefined;
		if (!erased && module && ts.isStringLiteral(module))
			specifiers.push(module.text);
		const loaded = ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword ? node.arguments[0] : undefined;
		if (loaded && ts.isStringLiteral(loaded))
			specifiers.push(loaded.text);
		ts.forEachChild(node, visit);
	};
	visit(ts.createSourceFile("module.ts", source, ts.ScriptTarget.Latest));
	return specifiers;
}

function resolve(from: string, specifier: string): string | null {
	if (!/^(\.|@\/)/.test(specifier))
		return null;

	const target = specifier.startsWith("@/") ? `src/${specifier.slice(2)}` : path.posix.join(path.posix.dirname(from), specifier);
	const file = [target, `${target}.ts`, `${target}.tsx`].find((candidate) => path.posix.extname(candidate) !== "" && existsSync(path.join(root, candidate)));
	if (file === undefined)
		throw new Error(`Cannot find ${specifier}, which ${from} imports.`);
	return file;
}

function isImpure(specifier: string): boolean {
	return /^(react|react-dom|three)(\/|$)|^@react-three\//.test(specifier);
}

// Each chain of imports that leads from the given files to React or three, written so the module at fault shows.
function impureChains(files: readonly string[]): { chains: string[]; reached: Set<string> } {
	const chains: string[] = [];
	const reached = new Set(files);
	const queue = files.map((file) => ({ file, chain: file }));
	for (const { file, chain } of queue) {
		if (!/\.tsx?$/.test(file))
			continue;

		for (const specifier of runtimeSpecifiers(readFileSync(path.join(root, file), "utf8"))) {
			if (isImpure(specifier))
				chains.push(`${chain} -> ${specifier}`);
			const target = resolve(file, specifier);
			if (target !== null && !reached.has(target)) {
				reached.add(target);
				queue.push({ file: target, chain: `${chain} -> ${target}` });
			}
		}
	}
	return { chains, reached };
}

describe("the simulation core", () => {
	it("never loads React or three, however far its imports lead", () => {
		const { chains, reached } = impureChains(coreFiles());

		expect(chains).toEqual([]);
		expect([...reached]).toEqual(expect.arrayContaining([
			"src/experience/discoveries/definitions.ts",
			"src/experience/types/Discovery.ts",
		]));
	});

	it("is told apart from a module built on three", () => {
		expect(impureChains(["src/experience/shared/colour.ts"]).chains).not.toEqual([]);
	});

	it("has its imports found in every form that survives the build", () => {
		const source = [
			"import { a } from \"./a\";",
			"import { type B } from \"./b\";",
			"import type { C } from \"./c\";",
			"import \"./d\";",
			"export { e } from \"./e\";",
			"export type { F } from \"./f\";",
			"const g = await import(\"./g\");",
			"// import { h } from \"./h\";",
		].join("\n");

		expect(runtimeSpecifiers(source)).toEqual(["./a", "./b", "./d", "./e", "./g"]);
	});
});
