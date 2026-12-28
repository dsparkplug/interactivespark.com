// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { stubAudio } from "../test/fakeAudio";
import { hiddenTracks } from "./catalogue";
import { useMusicStore } from "./musicStore";
import { playOfferedTune } from "./playTrack";

const [firstHidden] = hiddenTracks([]);

describe("playOfferedTune", () => {
	beforeEach(() => {
		stubAudio();
		useMusicStore.getState().reset();
	});

	it("does nothing while no tune is on offer", () => {
		const played = playOfferedTune();

		expect(played).toBe(false);
		expect(useMusicStore.getState().playing).toBe(false);
	});

	it("switches to the tune on offer, starts the music and withdraws the offer", () => {
		const music = useMusicStore.getState();
		const track = music.trackFound();
		music.offer(track?.id ?? null);

		const played = playOfferedTune();

		expect(played).toBe(true);
		expect(useMusicStore.getState()).toMatchObject({ selectedTrackId: firstHidden?.id, playing: true, offeredTrackId: null });
		expect(useMusicStore.getState().discChange?.trackId).toBe(firstHidden?.id);
	});

	it("makes one store update, so the music engine never sees the new tune while the music is still off", () => {
		const music = useMusicStore.getState();
		const track = music.trackFound();
		music.offer(track?.id ?? null);
		const updates: { selectedTrackId: string; playing: boolean }[] = [];
		const unsubscribe = useMusicStore.subscribe(({ selectedTrackId, playing }) => updates.push({ selectedTrackId, playing }));

		playOfferedTune();
		unsubscribe();

		expect(updates).toEqual([{ selectedTrackId: firstHidden?.id, playing: true }]);
	});
});
