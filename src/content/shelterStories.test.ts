import { describe, expect, it } from "vitest";
import { DiscoveryType, shelterTypes } from "@/experience/types/Discovery";
import type { ShelterStory } from "@/types/ShelterStory";
import { maxOverviewLength, shelterIntroduction, shelterStory } from "./shelterStories";

const shelters = [...shelterTypes];

function story(type: DiscoveryType): ShelterStory {
	const found = shelterStory(type);
	if (!found)
		throw new Error(`No story for ${type}.`);
	return found;
}

describe("shelterStories", () => {
	it.each(shelters)("tells %s's story", (type) => {
		expect(story(type).paragraphs.length).toBeGreaterThan(0);
	});

	it("gives a source for the shelters' history and for every story drawn from outside the forest", () => {
		const unsourced = shelters.filter((type) => type !== DiscoveryType.ShadowPassenger && story(type).sources.length === 0);

		expect(shelterIntroduction.sources.length).toBeGreaterThan(0);
		expect(unsourced).toEqual([]);
	});

	it.each(shelters)("keeps %s's overview short enough for four lines on a phone", (type) => {
		expect(story(type).overview.length).toBeLessThanOrEqual(maxOverviewLength);
	});

	it("writes every overview and paragraph in sentences without an em dash", () => {
		const texts = [...shelterIntroduction.paragraphs, ...shelters.flatMap((type) => [story(type).overview, ...story(type).paragraphs])];

		const badlyFormed = texts.filter((text) => !/^[A-Z].*[.!]$/.test(text) || text.includes("—"));

		expect(badlyFormed).toEqual([]);
	});

	it("links every source over https", () => {
		const sources = [...shelterIntroduction.sources, ...shelters.flatMap((type) => story(type).sources)];

		expect(sources.filter((source) => !source.url.startsWith("https://"))).toEqual([]);
	});

	it("has no story for a discovery that is not a bus shelter scene", () => {
		expect(shelterStory(DiscoveryType.Kangaroo)).toBeUndefined();
	});
});
