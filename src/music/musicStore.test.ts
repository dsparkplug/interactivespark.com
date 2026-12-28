// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { musicStorage } from "@/storage/storageKeys";
import { TrackSource } from "@/types/Music";
import { memoryStorage, throwingStorage } from "../test/storage";
import { handoverTrack } from "../test/tracks";
import { catalogue, defaultTrack, firstNonAiTrack, hiddenTracks } from "./catalogue";
import { musicSettings } from "./musicSettings";
import { hasFoundTunes, useMusicStore } from "./musicStore";

const storageKey = musicStorage.key;
const [aiHidden] = hiddenTracks([]).filter((track) => track.aiGenerated);
const [, nonAiSecond, nonAiThird] = catalogue.filter((track) => !track.aiGenerated);
if (aiHidden === undefined || nonAiSecond === undefined || nonAiThird === undefined)
	throw new Error("The catalogue needs a hidden AI-generated track and three tracks that are not.");

function writeFromAnotherTab(key: string, state: object): void {
	localStorage.setItem(key, JSON.stringify({ state, version: musicStorage.version }));
	window.dispatchEvent(new StorageEvent("storage", { key }));
}

// Plays a found track in its Bandcamp player, with another tune found as well.
function playOnBandcamp(): { track: string; other: string } {
	const other = useMusicStore.getState().trackFound();
	const track = handoverTrack().id;
	if (!other)
		throw new Error("The catalogue needs a hidden track.");

	useMusicStore.setState((state) => ({ foundTrackIds: [...state.foundTrackIds, track], selectedTrackId: track }));
	useMusicStore.getState().activateBandcamp();
	return { track, other: other.id };
}

describe("useMusicStore", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", memoryStorage());
		useMusicStore.getState().reset();
	});

	it("unlocks hidden mp3 tracks in catalogue order before any Spotify track", () => {
		const expected = hiddenTracks([]).filter((track) => track.source === TrackSource.File).map((track) => track.id);

		const found = expected.map(() => useMusicStore.getState().trackFound(() => 0.99)?.id);

		expect(found).toEqual(expected);
	});

	it("unlocks a random hidden Spotify track once the mp3s are found", () => {
		const fileCount = hiddenTracks([]).filter((track) => track.source === TrackSource.File).length;
		for (let i = 0; i < fileCount; i++)
			useMusicStore.getState().trackFound();
		const spotify = hiddenTracks(useMusicStore.getState().foundTrackIds);

		const found = useMusicStore.getState().trackFound(() => 0.99);

		expect(found?.id).toBe(spotify.at(-1)?.id);
	});

	it("returns null once every track has been found", () => {
		for (const _track of hiddenTracks([]))
			useMusicStore.getState().trackFound();

		expect(useMusicStore.getState().trackFound()).toBeNull();
		expect(hiddenTracks(useMusicStore.getState().foundTrackIds)).toEqual([]);
	});

	it("marks a found track as unseen", () => {
		const track = useMusicStore.getState().trackFound();

		expect(useMusicStore.getState().unseenTrackIds).toEqual([track?.id]);
	});

	it("marks every found track as seen when the track list opens", () => {
		useMusicStore.getState().trackFound();

		useMusicStore.getState().setPanelOpen(true);

		expect(useMusicStore.getState().unseenTrackIds).toEqual([]);
	});

	it("does not mark a track found while the track list is open as unseen", () => {
		useMusicStore.getState().setPanelOpen(true);

		useMusicStore.getState().trackFound();

		expect(useMusicStore.getState().unseenTrackIds).toEqual([]);
	});

	it("never saves the tune on offer", () => {
		useMusicStore.getState().offer(defaultTrack.id);

		const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as { state?: Record<string, unknown> };

		expect(saved.state).not.toHaveProperty("offeredTrackId");
	});

	it("announces the offered tune on the record player when it plays it", () => {
		useMusicStore.getState().offer(defaultTrack.id);

		useMusicStore.getState().playOffered();

		expect(useMusicStore.getState().discChange).toEqual({ trackId: defaultTrack.id, id: 1 });
	});

	it("announces the same tune again with a new id, so the record player starts over", () => {
		useMusicStore.getState().offer(defaultTrack.id);
		useMusicStore.getState().playOffered();
		useMusicStore.getState().offer(defaultTrack.id);

		useMusicStore.getState().playOffered();

		expect(useMusicStore.getState().discChange).toEqual({ trackId: defaultTrack.id, id: 2 });
	});

	it("does not announce an offered tune that is not available", () => {
		const [hidden] = hiddenTracks([]);
		useMusicStore.getState().offer(hidden?.id ?? null);

		useMusicStore.getState().playOffered();

		expect(useMusicStore.getState()).toMatchObject({ selectedTrackId: defaultTrack.id, discChange: null, playing: true });
	});

	it("moves to another found tune at random when one ends", () => {
		const found = hiddenTracks([]).slice(0, 2).map(() => useMusicStore.getState().trackFound()?.id);

		const moved = useMusicStore.getState().moveToAnotherFound(() => 0.99);

		expect(moved).toBe(true);
		expect(useMusicStore.getState().selectedTrackId).toBe(found[1]);
	});

	it("keeps the same tune when it is the only one found", () => {
		const moved = useMusicStore.getState().moveToAnotherFound(() => 0.5);

		expect(moved).toBe(false);
		expect(useMusicStore.getState().selectedTrackId).toBe(defaultTrack.id);
	});

	it("makes Bandcamp the active player and turns the music on", () => {
		playOnBandcamp();

		expect(useMusicStore.getState()).toMatchObject({ bandcampActive: true, playing: true });
	});

	it("does not start Bandcamp for a track that has no copy there", () => {
		useMusicStore.getState().activateBandcamp();

		expect(useMusicStore.getState()).toMatchObject({ bandcampActive: false, playing: false });
	});

	it("goes back to the track's own player once the music stops", () => {
		playOnBandcamp();

		useMusicStore.getState().togglePlaying();
		useMusicStore.getState().togglePlaying();

		expect(useMusicStore.getState()).toMatchObject({ bandcampActive: false, playing: true });
	});

	it("keeps Bandcamp the active player when the track already selected is chosen again", () => {
		const { track } = playOnBandcamp();

		useMusicStore.getState().select(track);

		expect(useMusicStore.getState().bandcampActive).toBe(true);
	});

	it("keeps Bandcamp the active player when the offered tune is the one already selected", () => {
		const { track } = playOnBandcamp();
		useMusicStore.getState().offer(track);

		useMusicStore.getState().playOffered();

		expect(useMusicStore.getState().bandcampActive).toBe(true);
	});

	it.each<[string, (other: string) => void]>([
		["another tune is chosen", (other) => useMusicStore.getState().select(other)],
		["the music moves to another tune by itself", () => useMusicStore.getState().moveToAnotherFound()],
		["the found tunes are forgotten", () => useMusicStore.getState().forgetFound()],
		["another offered tune is played", (other) => {
			useMusicStore.getState().offer(other);
			useMusicStore.getState().playOffered();
		}],
	])("ends the Bandcamp handover when %s", (_, change) => {
		const { track, other } = playOnBandcamp();

		change(other);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(track);
		expect(useMusicStore.getState().bandcampActive).toBe(false);
	});

	it("ignores a request to select a track that is still hidden", () => {
		const [hidden] = hiddenTracks([]);

		useMusicStore.getState().select(hidden?.id ?? "");

		expect(useMusicStore.getState().selectedTrackId).toBe(defaultTrack.id);
	});

	it("saves the selection, volume and found tracks but not whether music is playing", () => {
		const track = useMusicStore.getState().trackFound();
		useMusicStore.getState().select(track?.id ?? "");
		useMusicStore.getState().setVolume(0.25);
		useMusicStore.getState().setPlaying(true);

		const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as { state?: unknown };

		expect(saved.state).toEqual({
			selectedTrackId: track?.id,
			volume: 0.25,
			foundTrackIds: [track?.id],
			unseenTrackIds: [track?.id],
			spotifyPreview: false,
			feckOffAi: false,
		});
	});

	it("remembers on the next visit that Spotify played a preview", async () => {
		const state = { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: [], unseenTrackIds: [], spotifyPreview: true };
		localStorage.setItem(storageKey, JSON.stringify({ state, version: musicStorage.version }));

		await useMusicStore.persist.rehydrate();

		expect(useMusicStore.getState().spotifyPreview).toBe(true);
	});

	it("drops unknown tracks when restoring saved state", async () => {
		const [hidden] = hiddenTracks([]);
		const state = { selectedTrackId: "retired", volume: 0.3, foundTrackIds: [hidden?.id, "retired"], unseenTrackIds: ["retired"] };
		localStorage.setItem(storageKey, JSON.stringify({ state, version: musicStorage.version }));

		await useMusicStore.persist.rehydrate();

		const restored = useMusicStore.getState();
		expect(restored.selectedTrackId).toBe(defaultTrack.id);
		expect(restored.volume).toBe(0.3);
		expect(restored.foundTrackIds).toEqual([hidden?.id]);
		expect(restored.unseenTrackIds).toEqual([]);
		expect(restored.playing).toBe(false);
		expect(restored.spotifyPreview).toBe(false);
	});

	it("restores a version 1 save with the same checks as a current one", async () => {
		const [hidden, locked] = hiddenTracks([]);
		const state = { selectedTrackId: locked?.id, volume: 0.6, foundTrackIds: [hidden?.id], unseenTrackIds: [] };
		localStorage.setItem(storageKey, JSON.stringify({ state, version: 1 }));

		await useMusicStore.persist.rehydrate();

		expect(useMusicStore.getState().selectedTrackId).toBe(defaultTrack.id);
		expect(useMusicStore.getState().foundTrackIds).toEqual([hidden?.id]);
		expect(useMusicStore.getState().volume).toBe(0.6);
	});

	it("starts afresh from a version 1 save that is not valid", async () => {
		const error = vi.spyOn(console, "error");
		localStorage.setItem(storageKey, JSON.stringify({ state: { selectedTrackId: 7 }, version: 1 }));

		await useMusicStore.persist.rehydrate();

		expect(useMusicStore.getState().selectedTrackId).toBe(defaultTrack.id);
		expect(useMusicStore.getState().volume).toBe(musicSettings.defaultVolume);
		expect(error).not.toHaveBeenCalled();
	});

	it("keeps a tune another tab found when this tab next saves", () => {
		const [hidden] = hiddenTracks([]);
		const found = [hidden?.id];

		writeFromAnotherTab(storageKey, { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: found, unseenTrackIds: found });
		useMusicStore.getState().setVolume(0.2);

		const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as { state?: Record<string, unknown> };
		expect(useMusicStore.getState().foundTrackIds).toEqual(found);
		expect(saved.state).toMatchObject({ foundTrackIds: found, volume: 0.2 });
	});

	it("does not switch the tune this tab is playing when another tab chooses another", () => {
		const [hidden] = hiddenTracks([]);
		useMusicStore.getState().setPlaying(true);

		writeFromAnotherTab(storageKey, { selectedTrackId: hidden?.id, volume: 0.6, foundTrackIds: [hidden?.id], unseenTrackIds: [] });

		expect(useMusicStore.getState()).toMatchObject({ selectedTrackId: defaultTrack.id, foundTrackIds: [hidden?.id], playing: true });
	});

	it("treats a tune another tab found as seen while this tab's track list is open", () => {
		const [hidden] = hiddenTracks([]);
		const found = [hidden?.id];
		useMusicStore.getState().setPanelOpen(true);

		writeFromAnotherTab(storageKey, { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: found, unseenTrackIds: found });

		expect(useMusicStore.getState()).toMatchObject({ foundTrackIds: found, unseenTrackIds: [] });
	});

	it("forgets its tunes and settings when another tab removes the saved key", () => {
		const [hidden] = hiddenTracks([]);
		useMusicStore.setState({ foundTrackIds: [hidden?.id ?? ""], volume: 0.2, feckOffAi: true });

		localStorage.removeItem(storageKey);
		window.dispatchEvent(new StorageEvent("storage", { key: storageKey }));

		expect(useMusicStore.getState()).toMatchObject({ foundTrackIds: [], volume: 0.6, feckOffAi: false });
	});

	it("ignores another tab's write to a different key", () => {
		const [hidden] = hiddenTracks([]);

		writeFromAnotherTab("another-key", { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: [hidden?.id], unseenTrackIds: [] });

		expect(useMusicStore.getState().foundTrackIds).toEqual([]);
	});

	it("forgets the found tunes but keeps the volume and a tune that is still available", () => {
		useMusicStore.getState().setVolume(0.3);
		const found = useMusicStore.getState().trackFound();
		useMusicStore.getState().offer(found?.id ?? null);

		useMusicStore.getState().forgetFound();

		expect(useMusicStore.getState()).toMatchObject({
			foundTrackIds: [],
			unseenTrackIds: [],
			offeredTrackId: null,
			selectedTrackId: defaultTrack.id,
			volume: 0.3,
		});
		expect(hasFoundTunes(useMusicStore.getState())).toBe(false);
	});

	it("moves off a found tune that is selected when the found tunes are forgotten", () => {
		const found = useMusicStore.getState().trackFound();
		useMusicStore.getState().select(found?.id ?? "");

		useMusicStore.getState().forgetFound();

		expect(useMusicStore.getState().selectedTrackId).toBe(defaultTrack.id);
	});

	describe("with Feck Off AI mode", () => {
		it("gives and selects the first tune that is not AI-generated when only AI tunes are found", () => {
			useMusicStore.getState().setFeckOffAi(true);

			expect(useMusicStore.getState()).toMatchObject({
				feckOffAi: true,
				foundTrackIds: [firstNonAiTrack.id],
				unseenTrackIds: [],
				selectedTrackId: firstNonAiTrack.id,
			});
		});

		it("still gives its tune that is not AI-generated when the found tunes are forgotten", () => {
			useMusicStore.getState().setFeckOffAi(true);
			useMusicStore.getState().trackFound();

			useMusicStore.getState().forgetFound();

			expect(useMusicStore.getState()).toMatchObject({ foundTrackIds: [firstNonAiTrack.id], selectedTrackId: firstNonAiTrack.id });
			expect(hasFoundTunes(useMusicStore.getState())).toBe(false);
		});

		it("moves a playing AI tune on to another found tune at random", () => {
			const foundTrackIds = [aiHidden.id, nonAiSecond.id, nonAiThird.id];
			useMusicStore.setState({ foundTrackIds, playing: true });

			useMusicStore.getState().setFeckOffAi(true, () => 0.99);

			expect(useMusicStore.getState()).toMatchObject({ foundTrackIds, selectedTrackId: nonAiThird.id, playing: true });
		});

		it("keeps a selected tune that is not AI-generated", () => {
			useMusicStore.setState({ foundTrackIds: [nonAiSecond.id, nonAiThird.id], selectedTrackId: nonAiSecond.id });

			useMusicStore.getState().setFeckOffAi(true, () => 0.99);

			expect(useMusicStore.getState().selectedTrackId).toBe(nonAiSecond.id);
		});

		it("refuses to select an AI tune", () => {
			useMusicStore.getState().setFeckOffAi(true);

			useMusicStore.getState().select(defaultTrack.id);

			expect(useMusicStore.getState().selectedTrackId).toBe(firstNonAiTrack.id);
		});

		it("finds only tunes that are not AI-generated", () => {
			useMusicStore.getState().setFeckOffAi(true);

			const found = useMusicStore.getState().trackFound(() => 0);

			expect(found?.aiGenerated).toBe(false);
		});

		it("skips AI tunes when moving on after a tune ends", () => {
			useMusicStore.setState({ foundTrackIds: [aiHidden.id, nonAiSecond.id], selectedTrackId: nonAiSecond.id, feckOffAi: true });

			const moved = useMusicStore.getState().moveToAnotherFound(() => 0);

			expect(moved).toBe(false);
			expect(useMusicStore.getState().selectedTrackId).toBe(nonAiSecond.id);
		});

		it("keeps the selected tune when an offered AI tune is played", () => {
			useMusicStore.setState({ foundTrackIds: [aiHidden.id, nonAiSecond.id], selectedTrackId: nonAiSecond.id, feckOffAi: true });
			useMusicStore.getState().offer(aiHidden.id);

			useMusicStore.getState().playOffered();

			expect(useMusicStore.getState()).toMatchObject({ selectedTrackId: nonAiSecond.id, discChange: null, playing: true });
		});

		it("finds AI tunes again once it is switched off", () => {
			useMusicStore.getState().setFeckOffAi(true);

			useMusicStore.getState().setFeckOffAi(false);

			expect(useMusicStore.getState().trackFound()?.id).toBe(aiHidden.id);
		});

		it("saves the switch and restores it", async () => {
			useMusicStore.getState().setFeckOffAi(true);
			const saved = localStorage.getItem(storageKey) ?? "";
			useMusicStore.getState().reset();
			localStorage.setItem(storageKey, saved);

			await useMusicStore.persist.rehydrate();

			expect(useMusicStore.getState()).toMatchObject({ feckOffAi: true, selectedTrackId: firstNonAiTrack.id });
		});

		it("restores a save that selects an AI tune with the first tune that is allowed", async () => {
			const state = { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: [], unseenTrackIds: [], feckOffAi: true };
			localStorage.setItem(storageKey, JSON.stringify({ state, version: musicStorage.version }));

			await useMusicStore.persist.rehydrate();

			expect(useMusicStore.getState()).toMatchObject({ foundTrackIds: [firstNonAiTrack.id], selectedTrackId: firstNonAiTrack.id });
		});

		it("moves this tab off the AI tune it is playing when another tab switches it on", () => {
			useMusicStore.getState().setPlaying(true);

			writeFromAnotherTab(storageKey, {
				selectedTrackId: firstNonAiTrack.id,
				volume: 0.6,
				foundTrackIds: [firstNonAiTrack.id],
				unseenTrackIds: [],
				feckOffAi: true,
			});

			expect(useMusicStore.getState()).toMatchObject({ feckOffAi: true, selectedTrackId: firstNonAiTrack.id, playing: true });
		});
	});

	it("keeps working when storage throws", async () => {
		vi.stubGlobal("localStorage", throwingStorage());

		await useMusicStore.persist.rehydrate();
		const track = useMusicStore.getState().trackFound();

		expect(track).not.toBeNull();
		expect(useMusicStore.getState().foundTrackIds).toEqual([track?.id]);
	});
});
