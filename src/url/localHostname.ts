// Shared by the browser and the Pages Functions, so it imports by relative path only. A `.localhost` name always
// resolves to this machine, so it counts as local too.
const localHostnames: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLocalHostname(hostname: string): boolean {
	return localHostnames.has(hostname) || hostname.endsWith(".localhost");
}
