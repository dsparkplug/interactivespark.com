import { describe, expect, it } from "vitest";
import { nextVersion, siteVersion } from "./siteVersion.ts";

describe("nextVersion", () => {
	it("raises the patch number and keeps the major and minor numbers", () => {
		expect(nextVersion("1.0.9")).toBe("1.0.10");
	});

	it("rejects a version that is not major.minor.patch", () => {
		expect(() => nextVersion("1.0")).toThrow("major.minor.patch");
	});
});

describe("siteVersion", () => {
	it("uses the version the deploy script passes", () => {
		expect(siteVersion("1.2.3", "1.2.3")).toBe("1.2.3");
	});

	it("marks any other build as a development build of the next version", () => {
		expect(siteVersion("1.2.3", undefined)).toBe("1.2.3-dev");
	});
});
