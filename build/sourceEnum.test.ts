import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ModelName, TextureSet } from "../src/experience/types/Assets.ts";
import { DiscoveryType } from "../src/experience/types/Discovery.ts";
import { sourceEnumValue, sourceEnumValues } from "./sourceEnum.ts";

function source(file: string): string {
	return readFileSync(new URL(`../src/experience/types/${file}`, import.meta.url), "utf8");
}

describe("sourceEnumValues", () => {
	it("reads every value of the enums the asset and image scripts use", () => {
		expect(sourceEnumValues(source("Discovery.ts"), "DiscoveryType")).toEqual(Object.values(DiscoveryType));
		expect(sourceEnumValues(source("Assets.ts"), "TextureSet")).toEqual(Object.values(TextureSet));
		expect(sourceEnumValues(source("Assets.ts"), "ModelName")).toEqual(Object.values(ModelName));
	});

	it("throws when the enum is not in the source", () => {
		expect(() => sourceEnumValues(source("Assets.ts"), "Missing")).toThrow(/enum Missing/);
	});
});

describe("sourceEnumValue", () => {
	it("reads the value of one member by its name", () => {
		expect(sourceEnumValue(source("Assets.ts"), "ModelName", "Goanna")).toBe(ModelName.Goanna);
	});

	it("throws for a member the enum does not have", () => {
		expect(() => sourceEnumValue(source("Assets.ts"), "ModelName", "Dropbear")).toThrow("The enum ModelName has no member Dropbear.");
	});
});
