import { describe, expect, it } from "vitest";
import { partsInOrder } from "./patterns";

describe("partsInOrder", () => {
	it("matches a title with brackets literally", () => {
		expect(partsInOrder("Crow (DJ-Kicks) - Mixed").test("Crow (DJ-Kicks) - Mixed, Spotify")).toBe(true);
		expect(partsInOrder("Crow (DJ-Kicks) - Mixed").test("Crow DJ-Kicks - Mixed")).toBe(false);
	});

	it("allows anything between the parts but keeps their order", () => {
		expect(partsInOrder("Recovery", "Spotify").test("Recovery by Rival Consoles, Spotify")).toBe(true);
		expect(partsInOrder("Spotify", "Recovery").test("Recovery by Rival Consoles, Spotify")).toBe(false);
	});
});
