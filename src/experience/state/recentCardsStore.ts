import { create } from "zustand";
import type { DiscoveryType } from "../types/Discovery";

// A card from this visit, kept so it can be read again. The serial keys each card.
export interface RecentCard {
	type: DiscoveryType;
	note: string | null;
	serial: number;
}

interface RecentCardsState {
	cards: RecentCard[];
	record: (type: DiscoveryType, note: string | null) => void;
	clear: () => void;
}

export const recentCardsLimit = 5;

// The last few cards of this visit, newest first, one for each discovery, so a repeat find replaces its older card. They
// are not saved, so they last until the page is reloaded, and they outlive a visit to another page of the site.
export const useRecentCardsStore = create<RecentCardsState>()((set) => ({
	cards: [],
	record: (type, note) => set((state) => {
		const serial = (state.cards[0]?.serial ?? 0) + 1;
		const others = state.cards.filter((card) => card.type !== type);
		return { cards: [{ type, note, serial }, ...others].slice(0, recentCardsLimit) };
	}),
	clear: () => set({ cards: [] }),
}));
