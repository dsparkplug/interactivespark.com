import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { slowTestTimeout } from "../src/test/timeouts";

const root = new URL("../", import.meta.url);
const folders = ["src", "server", "functions", "build", "e2e", "scripts", "migrations", "docs", "public"];
const sourceFile = /\.(?:ts|tsx|mjs|css|json|py|gs|sql|html|md)$/;

// git treats a file holding a NUL byte as binary, so it shows no diff for it, cannot merge it, and leaves its line
// endings alone, and searches skip it. A string that needs the character uses the "\0" escape instead.
describe("source files", () => {
	it("contain no NUL bytes", { timeout: slowTestTimeout }, () => {
		const topLevel = readdirSync(root, { encoding: "utf8" }).filter((name) => sourceFile.test(name));
		const files = [...topLevel, ...folders.flatMap((folder) => readdirSync(new URL(folder, root), { recursive: true, encoding: "utf8" })
			.filter((name) => sourceFile.test(name))
			.map((name) => `${folder}/${name.replaceAll("\\", "/")}`))];

		const withNul = files.filter((file) => readFileSync(new URL(file, root)).includes(0));

		expect(files.length).toBeGreaterThan(100);
		expect(withNul).toEqual([]);
	});
});
