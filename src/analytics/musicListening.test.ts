// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalogue, defaultTrack, hiddenTracks } from "@/music/catalogue";
import { useMusicStore } from "@/music/musicStore";
import { makeWayForBandcamp, reportSpotifyPlaying } from "@/music/spotifyPlayback";
import { musicStorage } from "@/storage/storageKeys";
import { AnalyticsEventName } from "@/types/Analytics";
import { TrackSource } from "@/types/Music";
import { memoryStorage } from "../test/storage";
import { handoverTrack, spotifyOnlyTrack } from "../test/tracks";
import { setVisibility } from "../test/visibility";
import { AnalyticsTracker } from "./AnalyticsTracker";
import type { AnalyticsBatch, AnalyticsEvent } from "./eventSchema";
import { startMusicListening } from "./musicListening";

type TuneListened = Extract<AnalyticsEvent, { name: AnalyticsEventName.TuneListened }>;

describe("startMusicListening", () => {
	let time: number;
	let sent: AnalyticsBatch[];
	let tracker: AnalyticsTracker;
	let stop: () => void;

	const listened = (): TuneListened[] => {
		tracker.hide();
		return sent
			.flatMap((batch) => batch.events)
			.filter((event): event is TuneListened => event.name === AnalyticsEventName.TuneListened);
	};

	beforeEach(() => {
		useMusicStore.getState().reset();
		time = 0;
		sent = [];
		tracker = new AnalyticsTracker({ now: () => time, send: (body) => sent.push(JSON.parse(body) as AnalyticsBatch) > 0 }, true);
		tracker.interact();
		stop = startMusicListening(tracker, () => time);
	});

	afterEach(() => {
		stop();
	});

	it("reports the track, its source and the seconds listened when the music stops", () => {
		useMusicStore.getState().setPlaying(true);
		time = 95_400;
		useMusicStore.getState().setPlaying(false);

		expect(listened()).toEqual([expect.objectContaining({
			item: defaultTrack.id,
			detail: TrackSource.File,
			value: 95,
		})]);
	});

	it("reports the first track when another one is selected while playing", () => {
		const other = catalogue.find((track) => track.id !== defaultTrack.id);
		if (!other)
			throw new Error("The catalogue needs a second track.");
		useMusicStore.setState({ foundTrackIds: [other.id] });
		useMusicStore.getState().setPlaying(true);
		time = 10_000;

		useMusicStore.getState().select(other.id);
		time = 25_000;
		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => [event.item, event.value])).toEqual([[defaultTrack.id, 10], [other.id, 15]]);
	});

	it("ignores a stretch shorter than three seconds", () => {
		useMusicStore.getState().setPlaying(true);
		time = 2500;
		useMusicStore.getState().setPlaying(false);

		expect(listened()).toEqual([]);
	});

	it("reports the time so far when the page is hidden and keeps timing the music that plays on", () => {
		useMusicStore.getState().setPlaying(true);
		time = 30_000;
		tracker.hide();
		time = 50_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => event.value)).toEqual([30, 20]);
	});

	it("keeps timing an mp3 while the page is hidden, because it plays on", () => {
		useMusicStore.getState().setPlaying(true);
		time = 30_000;
		setVisibility("hidden");
		tracker.hide();
		time = 90_000;
		setVisibility("visible");
		time = 100_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => event.value)).toEqual([30, 70]);
	});

	it("keeps timing a Spotify track while the page is hidden, because it plays on", () => {
		const spotify = spotifyOnlyTrack();
		useMusicStore.setState({ foundTrackIds: [spotify.id] });
		useMusicStore.getState().select(spotify.id);
		useMusicStore.getState().setPlaying(true);
		reportSpotifyPlaying();
		time = 30_000;
		setVisibility("hidden");
		tracker.hide();
		time = 50_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => [event.item, event.value])).toEqual([[spotify.id, 30], [spotify.id, 20]]);
	});

	it("times a Spotify track from its first report of playing rather than from the press", () => {
		const spotify = spotifyOnlyTrack();
		useMusicStore.setState({ foundTrackIds: [spotify.id], selectedTrackId: spotify.id });
		useMusicStore.getState().setPlaying(true);
		time = 8_000;
		reportSpotifyPlaying();
		time = 20_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => event.value)).toEqual([12]);
	});

	it("stops timing a Spotify track when it pauses for the Bandcamp player, although the music stays on", () => {
		const spotify = spotifyOnlyTrack();
		useMusicStore.setState({ foundTrackIds: [spotify.id], selectedTrackId: spotify.id });
		useMusicStore.getState().setPlaying(true);
		reportSpotifyPlaying();
		time = 60_000;
		makeWayForBandcamp();
		time = 200_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => event.value)).toEqual([60]);
	});

	it("records nothing for a Spotify track that never starts", () => {
		const spotify = spotifyOnlyTrack();
		useMusicStore.setState({ foundTrackIds: [spotify.id], selectedTrackId: spotify.id });
		useMusicStore.getState().setPlaying(true);
		time = 40_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened()).toEqual([]);
	});

	it("reports a newly found tune", () => {
		const hidden = useMusicStore.getState().trackFound();

		tracker.hide();

		const found = sent.flatMap((batch) => batch.events).filter((event) => event.name === AnalyticsEventName.TuneFound);
		expect(found).toEqual([expect.objectContaining({ item: hidden?.id })]);
	});

	it("leaves a tune found in another tab for that tab to report", () => {
		vi.stubGlobal("localStorage", memoryStorage());
		const [hidden] = hiddenTracks([]);
		const state = { selectedTrackId: defaultTrack.id, volume: 0.6, foundTrackIds: [hidden?.id], unseenTrackIds: [hidden?.id] };
		localStorage.setItem(musicStorage.key, JSON.stringify({ state, version: musicStorage.version }));

		window.dispatchEvent(new StorageEvent("storage", { key: musicStorage.key }));
		tracker.hide();

		const found = sent.flatMap((batch) => batch.events).filter((event) => event.name === AnalyticsEventName.TuneFound);
		expect(useMusicStore.getState().foundTrackIds).toEqual([hidden?.id]);
		expect(found).toEqual([]);
	});

	it("times Spotify until the visitor presses the Bandcamp player, then times Bandcamp", () => {
		const id = handoverTrack().id;
		useMusicStore.setState({ foundTrackIds: [id], selectedTrackId: id, spotifyPreview: true });
		useMusicStore.getState().setPlaying(true);
		reportSpotifyPlaying();
		time = 10_000;
		useMusicStore.getState().activateBandcamp();
		time = 50_000;

		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => [event.detail, event.value])).toEqual([[TrackSource.Spotify, 10], [TrackSource.Bandcamp, 40]]);
	});

	it("counts a press on the Bandcamp player for at most 15 minutes, however often the page is hidden", () => {
		const id = handoverTrack().id;
		useMusicStore.setState({ foundTrackIds: [id], selectedTrackId: id, spotifyPreview: true });
		useMusicStore.getState().activateBandcamp();
		time = 600_000;
		tracker.hide();
		time = 7_200_000;
		tracker.hide();
		time = 14_400_000;

		expect(listened().map((event) => event.value)).toEqual([600, 300]);
	});

	it("starts a new limit when the visitor presses the Bandcamp player again", () => {
		const id = handoverTrack().id;
		useMusicStore.setState({ foundTrackIds: [id], selectedTrackId: id, spotifyPreview: true });
		useMusicStore.getState().activateBandcamp();
		time = 7_200_000;
		useMusicStore.getState().setPlaying(false);
		useMusicStore.getState().activateBandcamp();
		time = 7_260_000;
		useMusicStore.getState().setPlaying(false);

		expect(listened().map((event) => event.value)).toEqual([900, 60]);
	});
});
