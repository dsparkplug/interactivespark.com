import { describe, expect, it } from "vitest";
import { isLocalHostname } from "./localHostname";

describe("isLocalHostname", () => {
	it.each(["localhost", "127.0.0.1", "[::1]", "forest.localhost"])("treats %s as a local development server", (hostname) => {
		expect(isLocalHostname(hostname)).toBe(true);
	});

	it.each(["interactivespark.com", "interactivespark.pages.dev", "localhost.example.com", "notlocalhost"])(
		"treats %s as a real site",
		(hostname) => {
			expect(isLocalHostname(hostname)).toBe(false);
		},
	);
});
