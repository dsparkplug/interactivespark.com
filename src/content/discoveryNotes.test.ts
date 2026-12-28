import { describe, expect, it } from "vitest";
import { DiscoveryType, shelterTypes } from "@/experience/types/Discovery";
import { discoveryNotes, forestLifeFacts, maxNoteLength } from "./discoveryNotes";
import { forestLife } from "./forestLife";
import { shelterStory } from "./shelterStories";

const notedTypes = Object.values(DiscoveryType).filter((type) => type !== DiscoveryType.Music && !shelterTypes.has(type));

describe("discoveryNotes", () => {
	it.each(notedTypes)("gives %s at least ten notes", (type) => {
		expect(discoveryNotes(type).length).toBeGreaterThanOrEqual(10);
	});

	it.each(notedTypes)("keeps every %s note short enough for two lines on a phone", (type) => {
		const tooLong = discoveryNotes(type).filter((note) => note.length > maxNoteLength);

		expect(tooLong).toEqual([]);
	});

	it.each(notedTypes)("never repeats a %s note", (type) => {
		const notes = discoveryNotes(type);

		expect(new Set(notes).size).toBe(notes.length);
	});

	it.each(notedTypes)("writes every %s note as a sentence without an em dash", (type) => {
		const badlyFormed = discoveryNotes(type).filter((note) => !/^[A-Z].*[.!]$/.test(note) || note.includes("—"));

		expect(badlyFormed).toEqual([]);
	});

	it.each([...shelterTypes])("gives %s its story's overview as its only note", (type) => {
		expect(discoveryNotes(type)).toEqual([shelterStory(type)?.overview]);
	});

	it("gives every Forest Life animal two or three of its notes, so most stay a reward for finding it in the forest", () => {
		for (const { name, discovery } of forestLife) {
			if (discovery)
				expect(forestLifeFacts(discovery).length, name).toSatisfy((count: number) => count >= 2 && count <= 3);
		}
	});

	it("marks notes for Forest Life only on discoveries that have an entry there", () => {
		const linked = new Set(forestLife.map((entry) => entry.discovery));

		expect(Object.values(DiscoveryType).filter((type) => forestLifeFacts(type).length > 0 && !linked.has(type))).toEqual([]);
	});

	it("keeps a note marked for Forest Life among the discovery's notes in the forest", () => {
		expect(discoveryNotes(DiscoveryType.Koala)).toEqual(expect.arrayContaining([...forestLifeFacts(DiscoveryType.Koala)]));
	});

	it("gives a gramophone no notes, because its tune card stands in for the discovery card", () => {
		expect(discoveryNotes(DiscoveryType.Music)).toEqual([]);
	});
});
