import { describe, expect, it } from "vitest";
import { turnstileSiteKeyFor, turnstileTestSiteKey } from "./contact";

describe("turnstileSiteKeyFor", () => {
	it.each(["localhost", "forest.localhost"])("uses Cloudflare's test key on a local server at %s", (hostname) => {
		expect(turnstileSiteKeyFor(hostname)).toBe(turnstileTestSiteKey);
	});

	it("never uses the test key, which always passes, on the live site", () => {
		expect(turnstileSiteKeyFor("interactivespark.com")).not.toBe(turnstileTestSiteKey);
	});
});
