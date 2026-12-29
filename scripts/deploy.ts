// Builds and uploads the site as the version in package.json, then raises its patch number and commits that, so the
// next deploy gets its own number. Edit the major and minor numbers in package.json by hand. It must run
// under Bun, because it starts each step with the program that runs it.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { confirmUnchanged, type GitResult, packageChanged, releaseBranch, releaseCommit } from "../build/deployChecks.ts";
import { nextVersion, siteVersionVariable } from "../build/siteVersion.ts";

const packageUrl = new URL("../package.json", import.meta.url);

function run(command: string, args: string[], env: Record<string, string> = {}): boolean {
	const result = spawnSync(command, args, { stdio: "inherit", env: { ...process.env, ...env } });
	return result.status === 0;
}

function git(args: string[]): GitResult {
	return spawnSync("git", args, { encoding: "utf8" });
}

function fail(message: string): never {
	console.error(message);
	process.exit(1);
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

function attempt<T>(step: () => T): T {
	try {
		return step();
	} catch (error) {
		return fail(messageOf(error));
	}
}

const commit = attempt(() => releaseCommit(git));
const version = attempt(() => (JSON.parse(readFileSync(packageUrl, "utf8")) as { version: string }).version);
const next = attempt(() => nextVersion(version));
console.log(`Deploying v${version} from ${releaseBranch} at ${commit.slice(0, 7)}.`);

if (!run(process.execPath, ["run", "check"], { [siteVersionVariable]: version }))
	process.exit(1);

// The browser tests hold the accessibility checks, which the accessibility page promises run before every release.
if (!run(process.execPath, ["run", "e2e"]))
	fail("\nThe end-to-end tests failed, so nothing was deployed. If Playwright's browsers are missing, install them from this terminal with: bunx playwright install chromium webkit");

// Any build in the shared checkout rewrites dist/, so the upload is built into a folder that only this deploy writes.
const siteFolder = mkdtempSync(path.join(tmpdir(), "interactivespark-deploy-"));
process.on("exit", () => rmSync(siteFolder, { recursive: true, force: true }));
if (!run(process.execPath, ["x", "vite", "build", "--outDir", siteFolder, "--emptyOutDir"], { [siteVersionVariable]: version }))
	process.exit(1);

attempt(() => confirmUnchanged(git, commit));

const deployArgs = [
	"x", "wrangler", "pages", "deploy", siteFolder,
	"--project-name", "interactivespark",
	"--branch", releaseBranch,
	"--commit-hash", commit,
	"--commit-message", `v${version}`,
];
if (!run(process.execPath, deployArgs))
	process.exit(1);

// The upload takes a while, so package.json is read again in case it was edited meanwhile.
const packageText = readFileSync(packageUrl, "utf8");
const bumped = packageText.replace(`"version": "${version}"`, `"version": "${next}"`);
if (bumped === packageText)
	fail(`\nDeployed v${version}, but package.json no longer holds that version, so raise it by hand.`);

// The bump is committed on its own, which is only safe when package.json has no other changes waiting.
let otherChanges = false;
try {
	otherChanges = packageChanged(git);
} catch (error) {
	fail(`\nDeployed v${version}. ${messageOf(error)} Raise package.json to ${next} and commit it by hand.`);
}
writeFileSync(packageUrl, bumped);
console.log(`\nDeployed v${version}. package.json now holds ${next} for the next deploy.`);

if (otherChanges) {
	console.warn("package.json had other changes, so the version bump was left uncommitted. Commit it by hand.");
	process.exitCode = 1;
} else if (!run("git", ["commit", "--quiet", "-m", `Deployed v${version}`, "--", "package.json"])) {
	console.warn("Committing the version bump failed, so commit package.json by hand.");
	process.exitCode = 1;
}
