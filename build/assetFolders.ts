import { existsSync } from "node:fs";
import { rename, rm } from "node:fs/promises";

export function missingFiles(paths: readonly string[]): string[] {
	return paths.filter((path) => !existsSync(path));
}

// Builds into a sibling folder and swaps it in only once the build succeeds. The old folder is moved aside rather than
// deleted until the new one is in place, because on Windows a rename can fail while a watcher holds the folder.
export async function replaceFolder(target: string, build: (staging: string) => Promise<void>): Promise<void> {
	const staging = `${target}.tmp`;
	const previous = `${target}.old.tmp`;
	if (!existsSync(target) && existsSync(previous))
		await rename(previous, target);
	await rm(staging, { recursive: true, force: true });
	await rm(previous, { recursive: true, force: true });
	try {
		await build(staging);
		await swapIn(staging, target, previous);
	} catch (error) {
		await rm(staging, { recursive: true, force: true });
		throw error;
	}
	await rm(previous, { recursive: true, force: true });
}

async function swapIn(staging: string, target: string, previous: string): Promise<void> {
	const hadTarget = existsSync(target);
	if (hadTarget)
		await rename(target, previous);
	try {
		await rename(staging, target);
	} catch (error) {
		if (hadTarget)
			await rename(previous, target);
		throw error;
	}
}
