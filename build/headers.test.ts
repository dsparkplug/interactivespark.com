import { describe, expect, it } from "vitest";
import { parseHeaders, siteWideHeaders } from "./headers.ts";

function policyDirective(name: string): string[] {
	const policy = siteWideHeaders()["Content-Security-Policy"];
	if (policy === undefined)
		throw new Error("public/_headers sets no Content-Security-Policy.");
	const directive = policy.split(";").map((part) => part.trim().split(/\s+/)).find(([key]) => key === name);
	return directive?.slice(1) ?? [];
}

// The hosts are those of the Spotify iframe API in src/music/spotifyApi.ts, the Bandcamp player in BandcampEmbed.tsx and
// Turnstile in src/contact/turnstile.ts.
describe("public/_headers", () => {
	it("lets the Spotify player load its scripts and both music players load their frames", () => {
		expect(policyDirective("script-src"))
			.toEqual(expect.arrayContaining(["https://open.spotify.com", "https://embed-cdn.spotifycdn.com", "'unsafe-eval'"]));
		expect(policyDirective("frame-src")).toEqual(expect.arrayContaining(["https://open.spotify.com", "https://bandcamp.com"]));
	});

	it("lets the contact page load Cloudflare Turnstile's script and challenge frame", () => {
		expect(policyDirective("script-src")).toContain("https://challenges.cloudflare.com");
		expect(policyDirective("frame-src")).toContain("https://challenges.cloudflare.com");
	});

	it("lets the meshopt decoder compile its WebAssembly without relying on Spotify's 'unsafe-eval'", () => {
		expect(policyDirective("script-src")).toContain("'wasm-unsafe-eval'");
	});

	it("stops other sites from framing the page or loading plugins", () => {
		expect(policyDirective("frame-ancestors")).toEqual(["'none'"]);
		expect(policyDirective("object-src")).toEqual(["'none'"]);
		expect(siteWideHeaders()["X-Content-Type-Options"]).toBe("nosniff");
	});
});

describe("parseHeaders", () => {
	it("groups each path's indented headers under it and skips blank lines and comments", () => {
		const text = "# cache\n/assets/*\n  Cache-Control: immutable\n\n/*\n  Referrer-Policy: no-referrer\n  X-Test: a: b\n";

		expect(parseHeaders(text)).toEqual(new Map([
			["/assets/*", { "Cache-Control": "immutable" }],
			["/*", { "Referrer-Policy": "no-referrer", "X-Test": "a: b" }],
		]));
	});

	it("refuses a header line that comes before any path", () => {
		expect(() => parseHeaders("  X-Test: a\n")).toThrow(/outside any path/);
	});

	it("refuses a file with no block for every path", () => {
		expect(() => siteWideHeaders("/assets/*\n  Cache-Control: immutable\n")).toThrow(/no \/\* block/);
	});
});
