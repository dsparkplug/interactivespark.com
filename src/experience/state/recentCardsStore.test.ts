import { beforeEach, describe, expect, it } from "vitest";
import { DiscoveryType } from "../types/Discovery";
import { recentCardsLimit, useRecentCardsStore } from "./recentCardsStore";

function cardTypes(): DiscoveryType[] {
	return useRecentCardsStore.getState().cards.map((card) => card.type);
}

describe("useRecentCardsStore", () => {
	beforeEach(() => {
		useRecentCardsStore.getState().clear();
	});

	it("keeps each card with its note, newest first", () => {
		const { record } = useRecentCardsStore.getState();

		record(DiscoveryType.Koala, "Koalas sleep most of the day.");
		record(DiscoveryType.Wombat, null);

		expect(useRecentCardsStore.getState().cards.map(({ type, note }) => [type, note])).toEqual([
			[DiscoveryType.Wombat, null],
			[DiscoveryType.Koala, "Koalas sleep most of the day."],
		]);
	});

	it("replaces a discovery's older card when it is found again", () => {
		const { record } = useRecentCardsStore.getState();

		record(DiscoveryType.Possum, "One note.");
		record(DiscoveryType.Emu, "An emu note.");
		record(DiscoveryType.Possum, "Another note.");

		expect(useRecentCardsStore.getState().cards.map(({ type, note }) => [type, note])).toEqual([
			[DiscoveryType.Possum, "Another note."],
			[DiscoveryType.Emu, "An emu note."],
		]);
	});

	it("keeps only the newest few, dropping the oldest", () => {
		const { record } = useRecentCardsStore.getState();
		const found = [
			DiscoveryType.Emu,
			DiscoveryType.Koala,
			DiscoveryType.Wombat,
			DiscoveryType.Possum,
			DiscoveryType.Echidna,
			DiscoveryType.Lyrebird,
		];

		for (const type of found)
			record(type, null);

		expect(cardTypes()).toHaveLength(recentCardsLimit);
		expect(cardTypes()).not.toContain(DiscoveryType.Emu);
	});
});
