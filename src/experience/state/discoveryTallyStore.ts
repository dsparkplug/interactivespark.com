import { z } from "zod/mini";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { followOtherTabs } from "@/storage/followOtherTabs";
import { safeStorage } from "@/storage/safeStorage";
import { discoveryTallyStorage } from "@/storage/storageKeys";
import { DiscoveryType, shelterTypes } from "../types/Discovery";

export type DiscoveryCounts = Partial<Record<DiscoveryType, number>>;

// The serial restarts the highlight when the same type is revealed twice in a row.
interface LatestReveal {
	type: DiscoveryType;
	serial: number;
}

interface DiscoveryTallyState {
	counts: DiscoveryCounts;
	// How many discoveries had been revealed when the last bus shelter was, so the next waits its gap across visits.
	shelterFoundAt: number | null;
	latest: LatestReveal | null;
	record: (type: DiscoveryType) => void;
	clear: () => void;
}

interface PersistedTally {
	counts: DiscoveryCounts;
	shelterFoundAt: number | null;
}

export const maxDiscoveryCount = 99_999;

const discoveryType = z.enum(DiscoveryType);
const persistedSchema = z.object({ counts: z.record(z.string(), z.unknown()), shelterFoundAt: z.optional(z.unknown()) });

function restore(persisted: unknown): Partial<PersistedTally> {
	const result = persistedSchema.safeParse(persisted);
	if (!result.success)
		return {};

	const counts: DiscoveryCounts = {};
	for (const [key, value] of Object.entries(result.data.counts)) {
		const type = discoveryType.safeParse(key);
		if (type.success && typeof value === "number" && Number.isInteger(value) && value > 0)
			counts[type.data] = Math.min(value, maxDiscoveryCount);
	}
	const at = result.data.shelterFoundAt;
	const shelterFoundAt = typeof at === "number" && Number.isInteger(at) && at > 0 ? at : null;
	return { counts, shelterFoundAt };
}

export function totalFound(counts: Readonly<DiscoveryCounts>): number {
	return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export const useDiscoveryTallyStore = create<DiscoveryTallyState>()(persist((set) => ({
	counts: {},
	shelterFoundAt: null,
	latest: null,
	record: (type) => set((state) => {
		const counts = { ...state.counts, [type]: Math.min((state.counts[type] ?? 0) + 1, maxDiscoveryCount) };
		return {
			counts,
			shelterFoundAt: shelterTypes.has(type) ? totalFound(counts) : state.shelterFoundAt,
			latest: { type, serial: (state.latest?.serial ?? 0) + 1 },
		};
	}),
	clear: () => {
		set({ counts: {}, shelterFoundAt: null, latest: null });
		useDiscoveryTallyStore.persist.clearStorage();
	},
}), {
	name: discoveryTallyStorage.key,
	version: discoveryTallyStorage.version,
	storage: createJSONStorage(() => safeStorage),
	partialize: (state): PersistedTally => ({ counts: state.counts, shelterFoundAt: state.shelterFoundAt }),
	merge: (persisted, current) => {
		const { counts = {}, shelterFoundAt = null } = restore(persisted);
		return { ...current, counts, shelterFoundAt };
	},
}));

followOtherTabs(discoveryTallyStorage.key, () => useDiscoveryTallyStore.persist.rehydrate());
