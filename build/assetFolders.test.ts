import { existsSync, readFileSync } from "node:fs";
import type * as fileSystem from "node:fs/promises";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { missingFiles, replaceFolder } from "./assetFolders.ts";

const renames = vi.hoisted(() => ({ failOnceInto: "" }));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof fileSystem>();
	return {
		...actual,
		rename: async (from: string, to: string): Promise<void> => {
			if (to === renames.failOnceInto) {
				renames.failOnceInto = "";
				throw new Error("EPERM: operation not permitted, rename");
			}
			await actual.rename(from, to);
		},
	};
});

let parent = "";
let target = "";

async function writeNewBuild(staging: string): Promise<void> {
	await mkdir(staging);
	await writeFile(path.join(staging, "new.txt"), "new");
}

beforeEach(async () => {
	parent = await mkdtemp(path.join(os.tmpdir(), "asset-folders-"));
	target = path.join(parent, "files");
	await mkdir(target);
	await writeFile(path.join(target, "old.txt"), "old");
});

afterEach(async () => {
	renames.failOnceInto = "";
	await rm(parent, { recursive: true, force: true });
});

describe("replaceFolder", () => {
	it("replaces the folder with what the build wrote", async () => {
		await replaceFolder(target, writeNewBuild);

		expect(readFileSync(path.join(target, "new.txt"), "utf8")).toBe("new");
		expect(existsSync(path.join(target, "old.txt"))).toBe(false);
		expect(existsSync(`${target}.tmp`)).toBe(false);
		expect(existsSync(`${target}.old.tmp`)).toBe(false);
	});

	it("leaves the folder as it was and removes the partial build when the build fails", async () => {
		const failure = replaceFolder(target, async (staging) => {
			await writeNewBuild(staging);
			throw new Error("sharp failed");
		});

		await expect(failure).rejects.toThrow("sharp failed");
		expect(readFileSync(path.join(target, "old.txt"), "utf8")).toBe("old");
		expect(existsSync(`${target}.tmp`)).toBe(false);
	});

	it("puts the old folder back when the new one cannot be moved into place", async () => {
		renames.failOnceInto = target;

		await expect(replaceFolder(target, writeNewBuild)).rejects.toThrow("EPERM");

		expect(readFileSync(path.join(target, "old.txt"), "utf8")).toBe("old");
		expect(existsSync(`${target}.tmp`)).toBe(false);
		expect(existsSync(`${target}.old.tmp`)).toBe(false);
	});

	it("leaves the folder as it was when it cannot be moved aside", async () => {
		renames.failOnceInto = `${target}.old.tmp`;

		await expect(replaceFolder(target, writeNewBuild)).rejects.toThrow("EPERM");

		expect(readFileSync(path.join(target, "old.txt"), "utf8")).toBe("old");
		expect(existsSync(`${target}.tmp`)).toBe(false);
	});

	it("recovers a folder left aside by an earlier run that stopped partway", async () => {
		await rm(target, { recursive: true });
		await mkdir(`${target}.old.tmp`);
		await writeFile(path.join(`${target}.old.tmp`, "old.txt"), "old");

		await expect(replaceFolder(target, () => Promise.reject(new Error("sharp failed")))).rejects.toThrow("sharp failed");

		expect(readFileSync(path.join(target, "old.txt"), "utf8")).toBe("old");
	});
});

describe("missingFiles", () => {
	it("lists only the paths that do not exist", () => {
		const absent = path.join(target, "absent.txt");

		expect(missingFiles([path.join(target, "old.txt"), absent])).toEqual([absent]);
	});
});
