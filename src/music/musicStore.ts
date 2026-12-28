import { z } from "zod/mini";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { followOtherTabs } from "@/storage/followOtherTabs";
import { safeStorage } from "@/storage/safeStorage";
import { musicStorage, type StoredMusic } from "@/storage/storageKeys";
import { type MusicTrack, TrackSource } from "@/types/Music";
import { defaultTrack, findableTracks, firstNonAiTrack, isAvailable, isPlayable, playableTracks, playbackSource, trackById } from "./catalogue";
import { musicSettings } from "./musicSettings";
import { signal } from "./signal";

// The id restarts the record player's animation when the same tune is played twice in a row.
interface DiscChangeRequest {
	trackId: string;
	id: number;
}

export interface MusicState {
	selectedTrackId: string;
	volume: number;
	foundTrackIds: string[];
	unseenTrackIds: string[];
	playing: boolean;
	panelOpen: boolean;
	offeredTrackId: string | null;
	discChange: DiscChangeRequest | null;
	spotifyPreview: boolean;
	bandcampActive: boolean;
	feckOffAi: boolean;
	setPlaying: (playing: boolean) => void;
	togglePlaying: () => void;
	select: (id: string) => void;
	setVolume: (volume: number) => void;
	trackFound: (random?: () => number) => MusicTrack | null;
	offer: (trackId: string | null) => void;
	playOffered: () => boolean;
	clearDiscChange: () => void;
	setSpotifyPreview: (preview: boolean) => void;
	activateBandcamp: () => void;
	setPanelOpen: (open: boolean) => void;
	setFeckOffAi: (feckOffAi: boolean, random?: () => number) => void;
	moveToAnotherFound: (random?: () => number) => boolean;
	forgetFound: () => void;
	reset: () => void;
}

const persistedSchema: z.ZodMiniType<StoredMusic> = z.object({
	selectedTrackId: z.string(),
	volume: z.number().check(z.minimum(0), z.maximum(1)),
	foundTrackIds: z.array(z.string()),
	unseenTrackIds: z.array(z.string()),
	spotifyPreview: z.optional(z.boolean()),
	feckOffAi: z.optional(z.boolean()),
});

const nothingSaved: Required<StoredMusic> = {
	selectedTrackId: defaultTrack.id,
	volume: musicSettings.defaultVolume,
	foundTrackIds: [],
	unseenTrackIds: [],
	spotifyPreview: false,
	feckOffAi: false,
};

const initialState = {
	...nothingSaved,
	playing: false,
	panelOpen: false,
	offeredTrackId: null,
	discChange: null,
	bandcampActive: false,
};

// Another tab's find also reaches this store, when it follows that tab, so a find is reported from the action.
const found = signal<MusicTrack>();
export const onTrackFound = found.listen;

function nextDiscChange(previous: DiscChangeRequest | null, trackId: string): DiscChangeRequest {
	return { trackId, id: (previous?.id ?? 0) + 1 };
}

type Playback = Pick<MusicState, "playing" | "selectedTrackId">;

// Bandcamp's player stays the active one only while the music plays the track it was started for, so every change to
// either of those goes through here.
function withBandcamp<T extends Partial<Playback>>(state: MusicState, changes: T): T & Pick<MusicState, "bandcampActive"> {
	const { playing, selectedTrackId }: Playback = { ...state, ...changes };
	return { ...changes, bandcampActive: state.bandcampActive && playing && selectedTrackId === state.selectedTrackId };
}

function knownLockedIds(ids: readonly string[]): string[] {
	return ids.filter((id) => trackById(id)?.locked === true);
}

function playableId(id: string, foundTrackIds: readonly string[], feckOffAi: boolean): boolean {
	const track = trackById(id);
	return track !== undefined && isPlayable(track, foundTrackIds, feckOffAi);
}

type FeckOffAiChoice = Pick<StoredMusic, "foundTrackIds" | "selectedTrackId">;

// With no other tune found yet, Feck Off AI mode gives the first one that is not AI-generated, so there is still one to play. A
// selected AI tune moves on to another at random, as when a tune ends.
function feckOffAiChoice(foundTrackIds: readonly string[], selectedTrackId: string, random: () => number): FeckOffAiChoice {
	const found = playableTracks(foundTrackIds, true).length > 0 ? [...foundTrackIds] : [...foundTrackIds, firstNonAiTrack.id];
	if (playableId(selectedTrackId, found, true))
		return { foundTrackIds: found, selectedTrackId };

	const playable = playableTracks(found, true);
	const next = playable[Math.floor(random() * playable.length)] ?? firstNonAiTrack;
	return { foundTrackIds: found, selectedTrackId: next.id };
}

// Forgetting keeps Feck Off AI mode, which still gives its tune that is not AI-generated.
function forgottenChoice(selectedTrackId: string, feckOffAi: boolean): FeckOffAiChoice {
	const kept = playableId(selectedTrackId, [], feckOffAi) ? selectedTrackId : defaultTrack.id;
	return feckOffAi ? feckOffAiChoice([], kept, () => 0) : { foundTrackIds: [], selectedTrackId: kept };
}

export function hasFoundTunes(state: Pick<MusicState, "foundTrackIds" | "feckOffAi">): boolean {
	const left = forgottenChoice(defaultTrack.id, state.feckOffAi).foundTrackIds;
	return state.foundTrackIds.some((id) => !left.includes(id));
}

function restore(persisted: unknown): Required<StoredMusic> {
	const result = persistedSchema.safeParse(persisted);
	if (!result.success)
		return nothingSaved;

	const foundTrackIds = knownLockedIds(result.data.foundTrackIds);
	const selected = trackById(result.data.selectedTrackId);
	const feckOffAi = result.data.feckOffAi ?? false;
	const restored = {
		volume: result.data.volume,
		foundTrackIds,
		unseenTrackIds: knownLockedIds(result.data.unseenTrackIds).filter((id) => foundTrackIds.includes(id)),
		selectedTrackId: selected && isAvailable(selected, foundTrackIds) ? selected.id : defaultTrack.id,
		spotifyPreview: result.data.spotifyPreview ?? false,
		feckOffAi,
	};
	if (!feckOffAi)
		return restored;
	return { ...restored, ...feckOffAiChoice(restored.foundTrackIds, restored.selectedTrackId, () => 0) };
}

export const useMusicStore = create<MusicState>()(persist((set, get) => ({
	...initialState,
	setPlaying: (playing) => set((state) => withBandcamp(state, { playing })),
	togglePlaying: () => get().setPlaying(!get().playing),
	select: (id) => {
		const { foundTrackIds, feckOffAi } = get();
		if (playableId(id, foundTrackIds, feckOffAi))
			set((state) => withBandcamp(state, { selectedTrackId: id }));
	},
	setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
	trackFound: (random = Math.random) => {
		const hidden = findableTracks(get().foundTrackIds, get().feckOffAi);
		const file = hidden.find((entry) => entry.source === TrackSource.File);
		const track = file ?? hidden[Math.floor(random() * hidden.length)];
		if (!track)
			return null;

		// A tune found while the track list is open is seen straight away.
		set((state) => ({
			foundTrackIds: [...state.foundTrackIds, track.id],
			unseenTrackIds: state.panelOpen ? state.unseenTrackIds : [...state.unseenTrackIds, track.id],
		}));
		found.send(track);
		return track;
	},
	offer: (offeredTrackId) => set({ offeredTrackId }),
	playOffered: () => {
		const { offeredTrackId, foundTrackIds, feckOffAi, discChange } = get();
		if (offeredTrackId === null)
			return false;

		// The record player announces only a tune that was selected, as one that is not available plays nothing new.
		const track = trackById(offeredTrackId);
		const played = { playing: true, offeredTrackId: null };
		if (track && isPlayable(track, foundTrackIds, feckOffAi)) {
			const selected = { ...played, selectedTrackId: track.id, discChange: nextDiscChange(discChange, track.id) };
			set((state) => withBandcamp(state, selected));
		} else {
			set(played);
		}
		return true;
	},
	clearDiscChange: () => set({ discChange: null }),
	setSpotifyPreview: (spotifyPreview) => set({ spotifyPreview }),
	activateBandcamp: () => {
		const track = trackById(get().selectedTrackId);
		if (track && playbackSource(track, true) === TrackSource.Bandcamp)
			set({ bandcampActive: true, playing: true });
	},
	setPanelOpen: (panelOpen) => set((state) => ({ panelOpen, unseenTrackIds: panelOpen ? [] : state.unseenTrackIds })),
	setFeckOffAi: (feckOffAi, random = Math.random) => set((state) => {
		if (!feckOffAi)
			return { feckOffAi };

		const choice = feckOffAiChoice(state.foundTrackIds, state.selectedTrackId, random);
		return withBandcamp(state, { feckOffAi, ...choice });
	}),
	moveToAnotherFound: (random = Math.random) => {
		const { selectedTrackId, foundTrackIds, feckOffAi } = get();
		const others = playableTracks(foundTrackIds, feckOffAi).filter((track) => track.id !== selectedTrackId);
		const next = others[Math.floor(random() * others.length)];
		if (!next)
			return false;

		set((state) => withBandcamp(state, { selectedTrackId: next.id }));
		return true;
	},
	forgetFound: () => set((state) => {
		const choice = forgottenChoice(state.selectedTrackId, state.feckOffAi);
		return withBandcamp(state, { ...choice, unseenTrackIds: [], offeredTrackId: null });
	}),
	reset: () => set(initialState),
}), {
	name: musicStorage.key,
	version: musicStorage.version,
	// An older save has the same shape, and restore checks every save, so it is restored as it is.
	migrate: (persisted) => persisted,
	storage: createJSONStorage(() => safeStorage),
	partialize: (state): StoredMusic => ({
		selectedTrackId: state.selectedTrackId,
		volume: state.volume,
		foundTrackIds: state.foundTrackIds,
		unseenTrackIds: state.unseenTrackIds,
		spotifyPreview: state.spotifyPreview,
		feckOffAi: state.feckOffAi,
	}),
	// Another tab's choice of tune does not switch the one this tab is playing, unless Feck Off AI mode rules that tune out, and
	// its new tunes are seen at once in an open track list, as this tab's own are.
	merge: (persisted, current) => {
		const merged = { ...current, ...restore(persisted) };
		if (current.playing && playableId(current.selectedTrackId, merged.foundTrackIds, merged.feckOffAi))
			merged.selectedTrackId = current.selectedTrackId;
		if (current.panelOpen)
			merged.unseenTrackIds = current.unseenTrackIds;
		return withBandcamp(current, merged);
	},
}));

followOtherTabs(musicStorage.key, () => useMusicStore.persist.rehydrate());
