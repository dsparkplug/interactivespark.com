import { readFileSync } from "node:fs";

const headersFile = new URL("../public/_headers", import.meta.url);

// Reads Cloudflare Pages' _headers format: a path pattern on its own line, then indented "Name: value" lines.
export function parseHeaders(text: string): Map<string, Record<string, string>> {
	const rules = new Map<string, Record<string, string>>();
	let current: Record<string, string> | undefined;
	for (const line of text.split(/\r?\n/)) {
		if (line.trim() === "" || line.trimStart().startsWith("#"))
			continue;

		if (!/^\s/.test(line)) {
			current = {};
			rules.set(line.trim(), current);
			continue;
		}

		const colon = line.indexOf(":");
		if (current === undefined || colon < 0)
			throw new Error(`public/_headers has a line outside any path or without a colon: "${line.trim()}".`);

		current[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
	}
	return rules;
}

// The headers Cloudflare Pages sends with every response. `vite preview` sends them too, so the end-to-end tests run
// under the production Content-Security-Policy.
export function siteWideHeaders(text = readFileSync(headersFile, "utf8")): Record<string, string> {
	const headers = parseHeaders(text).get("/*");
	if (headers === undefined)
		throw new Error("public/_headers has no /* block.");
	return headers;
}
