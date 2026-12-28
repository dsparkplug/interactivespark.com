import { create } from "zustand";
import type { DiscoveryType } from "../types/Discovery";
import { RendererBackend } from "../types/RendererBackend";

// The serial changes with every announcement, so the same message twice in a row is read out twice.
interface Announcement {
	text: string;
	serial: number;
}

// The serial gives each card a new key, so a card that replaces another starts its animation again. A held card waits
// and starts its duration once it is released.
export interface DiscoveryCard {
	type: DiscoveryType;
	note: string;
	duration: number;
	serial: number;
	held: boolean;
	// Stays until closed or replaced, rather than fading after its duration.
	stays: boolean;
}

interface ExperienceUiState {
	renderer: RendererBackend;
	loaded: boolean;
	loadTimedOut: boolean;
	loadProgress: number;
	hintVisible: boolean;
	// Whether easy movement is on and its ride is going rather than off or halted at a discovery, for the Ride button, and
	// the ride the button last asked for, which the forest takes up at once.
	rideAvailable: boolean;
	riding: boolean;
	rideRequest: boolean | null;
	announcement: Announcement;
	discoveryCard: DiscoveryCard | null;
	setRenderer: (renderer: RendererBackend) => void;
	setLoadProgress: (loadProgress: number) => void;
	finishLoading: (timedOut?: boolean) => void;
	dismissHint: () => void;
	setRideAvailable: (rideAvailable: boolean) => void;
	setRiding: (riding: boolean) => void;
	requestRide: (riding: boolean) => void;
	clearRideRequest: () => void;
	announce: (message: string) => void;
	showDiscoveryCard: (type: DiscoveryType, note: string, duration: number, stays?: boolean) => void;
	holdDiscoveryCard: (held: boolean) => void;
	clearDiscoveryCard: () => void;
	reset: () => void;
}

const initialState = {
	renderer: RendererBackend.Pending,
	loaded: false,
	loadTimedOut: false,
	loadProgress: 0,
	hintVisible: true,
	rideAvailable: false,
	riding: false,
	rideRequest: null,
	announcement: { text: "", serial: 0 },
	discoveryCard: null,
};

function loadingFinished(timedOut: boolean): Pick<ExperienceUiState, "loaded" | "loadTimedOut" | "loadProgress"> {
	return { loaded: true, loadTimedOut: timedOut, loadProgress: 1 };
}

export const useExperienceUiStore = create<ExperienceUiState>()((set) => ({
	...initialState,
	// The fallback scene has nothing to load, so falling back ends the loading screen.
	setRenderer: (renderer) => set((state) => {
		if (renderer === RendererBackend.Fallback && !state.loaded)
			return { renderer, ...loadingFinished(false) };
		return { renderer };
	}),
	setLoadProgress: (loadProgress) => set({ loadProgress }),
	finishLoading: (timedOut = false) => set((state) => (state.loaded ? state : loadingFinished(timedOut))),
	dismissHint: () => set((state) => (state.hintVisible ? { hintVisible: false } : state)),
	setRideAvailable: (rideAvailable) => set({ rideAvailable }),
	setRiding: (riding) => set({ riding }),
	requestRide: (riding) => set({ rideRequest: riding }),
	clearRideRequest: () => set({ rideRequest: null }),
	announce: (text) => set((state) => ({ announcement: { text, serial: state.announcement.serial + 1 } })),
	showDiscoveryCard: (type, note, duration, stays = false) => set((state) => ({
		discoveryCard: { type, note, duration, serial: (state.discoveryCard?.serial ?? 0) + 1, held: false, stays },
	})),
	holdDiscoveryCard: (held) => set((state) => (
		state.discoveryCard === null ? state : { discoveryCard: { ...state.discoveryCard, held } }
	)),
	clearDiscoveryCard: () => set({ discoveryCard: null }),
	reset: () => set(initialState),
}));
