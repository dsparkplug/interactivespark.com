import { describe, expect, it } from "vitest";
import { confirmUnchanged, type Git, type GitResult, packageChanged, releaseCommit } from "./deployChecks.ts";

const head = "0123456789abcdef0123456789abcdef01234567";
const moved = "fedcba9876543210fedcba9876543210fedcba98";

interface Repository {
	status?: GitResult;
	ignored?: GitResult;
	branch?: GitResult;
	commit?: string;
	diff?: number;
}

function ok(stdout: string): GitResult {
	return { status: 0, stdout };
}

function fakeGit({ status = ok(""), ignored = ok(""), branch = ok("main\n"), commit = head, diff = 0 }: Repository = {}): Git {
	const answers: Record<string, GitResult> = {
		"status --porcelain": status,
		"status --porcelain --ignored -- public": ignored,
		"symbolic-ref --quiet --short HEAD": branch,
		"rev-parse HEAD": ok(`${commit}\n`),
		"diff --quiet HEAD -- package.json": { status: diff, stdout: "" },
	};
	return (args) => answers[args.join(" ")] ?? { status: 128, stdout: "" };
}

describe("releaseCommit", () => {
	it("returns the commit at HEAD for a clean checkout of main", () => {
		expect(releaseCommit(fakeGit())).toBe(head);
	});

	it("refuses a working tree with uncommitted changes", () => {
		const git = fakeGit({ status: ok(" M src/main.tsx\n") });

		expect(() => releaseCommit(git)).toThrow("The working tree has uncommitted changes.");
	});

	it("refuses when the git status cannot be read", () => {
		const git = fakeGit({ status: { status: 128, stdout: "" } });

		expect(() => releaseCommit(git)).toThrow("Could not read the git status.");
	});

	it("refuses files under public that git ignores, since the build would publish them", () => {
		const git = fakeGit({ ignored: ok("!! public/Thumbs.db\n!! public/models/draft.tmp\n") });

		expect(() => releaseCommit(git)).toThrow("The build would publish files that git ignores: public/Thumbs.db, public/models/draft.tmp.");
	});

	it("refuses when the files git ignores cannot be listed", () => {
		const git = fakeGit({ ignored: { status: 128, stdout: "" } });

		expect(() => releaseCommit(git)).toThrow("Could not list the files git ignores in public/.");
	});

	it("refuses a worktree branch and names it", () => {
		const git = fakeGit({ branch: ok("topic/feature\n") });

		expect(() => releaseCommit(git)).toThrow("Deploys run from the tip of main, but HEAD is on topic/feature.");
	});

	it("refuses a detached HEAD", () => {
		const git = fakeGit({ branch: { status: 1, stdout: "" } });

		expect(() => releaseCommit(git)).toThrow("but HEAD is detached.");
	});
});

describe("confirmUnchanged", () => {
	it("accepts a repository that has not changed since the check began", () => {
		expect(() => confirmUnchanged(fakeGit(), head)).not.toThrow();
	});

	it("refuses when a commit was made during the check", () => {
		const git = fakeGit({ commit: moved });

		expect(() => confirmUnchanged(git, head)).toThrow("HEAD moved from 0123456 to fedcba9 during the check and build, so nothing was uploaded.");
	});

	it("refuses when a file was added during the check", () => {
		const git = fakeGit({ status: ok("?? server/new.ts\n") });

		expect(() => confirmUnchanged(git, head)).toThrow("The repository changed during the check and build, so nothing was uploaded. The working tree");
	});

	it("refuses when a file that git ignores appeared under public during the check", () => {
		const git = fakeGit({ ignored: ok("!! public/Thumbs.db\n") });

		expect(() => confirmUnchanged(git, head)).toThrow("The repository changed during the check and build, so nothing was uploaded. The build would");
	});

	it("refuses when another branch was checked out during the check", () => {
		const git = fakeGit({ branch: ok("topic/feature\n") });

		expect(() => confirmUnchanged(git, head)).toThrow("HEAD is on topic/feature");
	});
});

describe("packageChanged", () => {
	it("reports whether package.json differs from HEAD", () => {
		expect(packageChanged(fakeGit({ diff: 0 }))).toBe(false);
		expect(packageChanged(fakeGit({ diff: 1 }))).toBe(true);
	});

	it("throws when git cannot compare package.json", () => {
		expect(() => packageChanged(fakeGit({ diff: 128 }))).toThrow("Could not check package.json for changes.");
	});
});
