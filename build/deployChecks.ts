// The deploy script's checks on the repository, kept here so they can be tested with a stand-in for git.
export interface GitResult {
	status: number | null;
	stdout: string;
}

export type Git = (args: string[]) => GitResult;

export const releaseBranch = "main";

const publicFolder = "public";

function gitOutput(git: Git, args: string[]): string | null {
	const result = git(args);
	return result.status === 0 ? result.stdout.trim() : null;
}

function shortCommit(commit: string): string {
	return commit.slice(0, 7);
}

// Returns the commit to deploy. Only a clean checkout of main may deploy, so the version bump is committed on main
// and two branches cut from it cannot publish the same version.
export function releaseCommit(git: Git): string {
	const status = gitOutput(git, ["status", "--porcelain"]);
	if (status === null)
		throw new Error("Could not read the git status.");
	if (status !== "")
		throw new Error("The working tree has uncommitted changes. Commit them first, so the deployed version matches a commit.");

	// The build copies public/ whole, so a file there that git ignores would be published without being in any commit.
	const ignored = gitOutput(git, ["status", "--porcelain", "--ignored", "--", publicFolder]);
	if (ignored === null)
		throw new Error(`Could not list the files git ignores in ${publicFolder}/.`);
	if (ignored !== "") {
		const files = ignored.split("\n").map((line) => line.slice(3)).join(", ");
		throw new Error(`The build would publish files that git ignores: ${files}. Remove them first.`);
	}

	const branch = gitOutput(git, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
	if (branch !== releaseBranch) {
		const where = branch === null ? "HEAD is detached" : `HEAD is on ${branch}`;
		throw new Error(`Deploys run from the tip of ${releaseBranch}, but ${where}. Merge the release into ${releaseBranch} and deploy from the checkout that has it.`);
	}

	const commit = gitOutput(git, ["rev-parse", "HEAD"]);
	if (!commit)
		throw new Error("Could not read the commit at HEAD.");

	return commit;
}

// The check and build take minutes and other sessions share the checkout, so the repository is checked again before
// the upload.
export function confirmUnchanged(git: Git, commit: string): void {
	let current: string;
	try {
		current = releaseCommit(git);
	} catch (error) {
		throw new Error(`The repository changed during the check and build, so nothing was uploaded. ${(error as Error).message}`, { cause: error });
	}
	if (current !== commit)
		throw new Error(`HEAD moved from ${shortCommit(commit)} to ${shortCommit(current)} during the check and build, so nothing was uploaded. Deploy again.`);
}

// git diff exits 0 for no changes and 1 for changes. Anything else, such as 128 outside a repository, is an error.
export function packageChanged(git: Git): boolean {
	const status = git(["diff", "--quiet", "HEAD", "--", "package.json"]).status;
	if (status !== 0 && status !== 1)
		throw new Error("Could not check package.json for changes.");

	return status === 1;
}
