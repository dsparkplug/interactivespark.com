// The version in package.json is the one the next deploy publishes. The major and minor numbers are edited by hand,
// and the deploy script raises the patch number after each successful upload.
const versionPattern = /^(\d+)\.(\d+)\.(\d+)$/;

export const siteVersionVariable = "SITE_VERSION";

function parseVersion(version: string): [number, number, number] {
	const match = versionPattern.exec(version);
	if (!match)
		throw new Error(`The version "${version}" in package.json is not of the form major.minor.patch.`);

	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function nextVersion(version: string): string {
	const [major, minor, patch] = parseVersion(version);
	return `${major}.${minor}.${patch + 1}`;
}

// Only the deploy script sets the variable, so any other build is marked as a development build of the next version.
export function siteVersion(packageVersion: string, deployedVersion: string | undefined): string {
	parseVersion(packageVersion);
	return deployedVersion ?? `${packageVersion}-dev`;
}
