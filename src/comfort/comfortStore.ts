import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DiscoveryType } from "@/experience/types/Discovery";
import { followOtherTabs } from "@/storage/followOtherTabs";
import { safeStorage } from "@/storage/safeStorage";
import { comfortStorage, type StoredComfort } from "@/storage/storageKeys";
import { MotionPreference } from "@/types/MotionPreference";

export interface Comfort extends StoredComfort {
	motion: MotionPreference;
}

interface ComfortState extends Comfort {
	setMotion: (motion: MotionPreference) => void;
	setStartlingScenes: (startlingScenes: boolean) => void;
	setCardsStay: (cardsStay: boolean) => void;
	setEasyMovement: (easyMovement: boolean) => void;
	setStopForEyes: (stopForEyes: boolean) => void;
	reset: () => void;
}

export const defaultComfort: Comfort = {
	motion: MotionPreference.System,
	startlingScenes: true,
	cardsStay: false,
	easyMovement: false,
	stopForEyes: false,
};

function restore(persisted: unknown): Comfort {
	if (typeof persisted !== "object" || persisted === null)
		return defaultComfort;

	const saved = persisted as Partial<Record<keyof StoredComfort, unknown>>;
	return {
		motion: Object.values(MotionPreference).find((motion) => motion === saved.motion) ?? MotionPreference.System,
		startlingScenes: saved.startlingScenes !== false,
		cardsStay: saved.cardsStay === true,
		easyMovement: saved.easyMovement === true,
		stopForEyes: saved.stopForEyes === true,
	};
}

// The visitor's comfort settings, saved so they hold on every visit.
export const useComfortStore = create<ComfortState>()(persist((set) => ({
	...defaultComfort,
	setMotion: (motion) => set({ motion }),
	setStartlingScenes: (startlingScenes) => set({ startlingScenes }),
	setCardsStay: (cardsStay) => set({ cardsStay }),
	setEasyMovement: (easyMovement) => set({ easyMovement }),
	setStopForEyes: (stopForEyes) => set({ stopForEyes }),
	reset: () => set(defaultComfort),
}), {
	name: comfortStorage.key,
	version: comfortStorage.version,
	storage: createJSONStorage(() => safeStorage),
	partialize: ({ motion, startlingScenes, cardsStay, easyMovement, stopForEyes }): Comfort => (
		{ motion, startlingScenes, cardsStay, easyMovement, stopForEyes }
	),
	merge: (persisted, current) => ({ ...current, ...restore(persisted) }),
}));

followOtherTabs(comfortStorage.key, () => useComfortStore.persist.rehydrate());

// Whether motion is reduced, from the visitor's choice and, when they follow it, the system's setting.
export function motionReduced(motion: MotionPreference, systemReduced: boolean): boolean {
	if (motion === MotionPreference.System)
		return systemReduced;
	return motion === MotionPreference.Reduced;
}

// The forest's configuration layer for the visitor's comfort settings. Motion is not part of it, because it chooses
// whether the reduced-motion layer applies. The Yowie is the one startling scene, so switching them off turns it off.
export function comfortLayer({ startlingScenes, cardsStay, easyMovement, stopForEyes }: Comfort): unknown {
	const layer = { accessibility: { easyMovement, stopForEyes }, ui: { cardsStay } };
	if (startlingScenes)
		return layer;
	return { ...layer, discoveries: { types: { [DiscoveryType.Yowie]: { enabled: false } } } };
}
