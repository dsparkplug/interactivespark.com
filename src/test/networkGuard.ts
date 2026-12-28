import { beforeEach, vi } from "vitest";

function rejectNetwork(input: unknown): never {
	throw new Error(`Unmocked network request in a test: ${String(input)}`);
}

class GuardedXmlHttpRequest {
	open(_method: string, url: string): never {
		return rejectNetwork(url);
	}
}

// Every test project installs this, so a request that a test forgot to mock fails instead of reaching the network.
beforeEach(() => {
	vi.stubGlobal("fetch", (input: unknown) => Promise.reject(new Error(`Unmocked network request in a test: ${String(input)}`)));
	vi.stubGlobal("XMLHttpRequest", GuardedXmlHttpRequest);
});
