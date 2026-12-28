import { act, render, type RenderResult, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { type SpotifyController, SpotifyEvent, type SpotifyIframeApi, type SpotifyPlaybackUpdate } from "@/types/Spotify";
import { handoverTrack, spotifyOnlyTrack } from "../test/tracks";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import { loadSpotifyApi } from "./spotifyApi";
import { SpotifyEmbed } from "./SpotifyEmbed";
import { makeWayForBandcamp, onSpotifyPlaying } from "./spotifyPlayback";
import { spotifyTrackId } from "./tuneLabels";

const listeners = new Map<SpotifyEvent, (update: SpotifyPlaybackUpdate) => void>();
const commands = { play: vi.fn(), pause: vi.fn(), resume: vi.fn() };
const fakeApi: SpotifyIframeApi = {
	createController: (_element, _options, callback) => callback({
		...commands,
		seek: vi.fn(),
		destroy: vi.fn(),
		addListener: (event: SpotifyEvent, listener: (update: SpotifyPlaybackUpdate) => void) => void listeners.set(event, listener),
	}),
};

vi.mock("./spotifyApi", () => ({ loadSpotifyApi: vi.fn(() => Promise.resolve(fakeApi)) }));

const withBandcamp = handoverTrack().spotifyId;
const withoutBandcamp = spotifyOnlyTrack().spotifyId;

function report(duration: number, position = 0, isBuffering = false): void {
	act(() => listeners.get(SpotifyEvent.PlaybackUpdate)?.({ data: { isPaused: false, isBuffering, duration, position } }));
}

function reportPaused(duration: number, position: number): void {
	act(() => listeners.get(SpotifyEvent.PlaybackUpdate)?.({ data: { isPaused: true, isBuffering: false, duration, position } }));
}

async function showPreview(spotifyId: string, playing: boolean): Promise<RenderResult> {
	const ids = [withBandcamp, withoutBandcamp].map(spotifyTrackId);
	useMusicStore.setState({ foundTrackIds: ids, selectedTrackId: spotifyTrackId(spotifyId), spotifyPreview: true, playing });
	const view = render(<SpotifyEmbed spotifyId={spotifyId} visible hasFallback={spotifyId === withBandcamp} />);
	await vi.waitFor(() => expect(listeners.has(SpotifyEvent.PlaybackUpdate)).toBe(true));
	return view;
}

async function playPreviewToTheEnd(spotifyId: string): Promise<void> {
	await showPreview(spotifyId, true);
	report(30_000, 30_000);
}

describe("SpotifyEmbed", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		listeners.clear();
		useMusicStore.getState().reset();
	});

	it("offers a login and the Spotify app when Spotify plays a preview", async () => {
		render(<SpotifyEmbed spotifyId={withBandcamp} visible hasFallback={false} />);
		await vi.waitFor(() => expect(listeners.has(SpotifyEvent.PlaybackUpdate)).toBe(true));

		report(24_777);

		expect(await screen.findByRole("link", { name: "Log in to Spotify" })).toHaveAttribute("href", "https://accounts.spotify.com/login");
		expect(screen.getByRole("link", { name: "open it in Spotify" })).toHaveAttribute("href", `https://open.spotify.com/track/${withBandcamp}`);
	});

	it("says nothing when Spotify plays the full track", async () => {
		render(<SpotifyEmbed spotifyId={withBandcamp} visible hasFallback={false} />);
		await vi.waitFor(() => expect(listeners.has(SpotifyEvent.PlaybackUpdate)).toBe(true));

		report(290_201);

		expect(screen.queryByText(/playing a preview/)).not.toBeInTheDocument();
	});

	it("turns the music off when Spotify's player cannot be loaded", async () => {
		vi.mocked(loadSpotifyApi).mockRejectedValueOnce(new Error("blocked"));
		useMusicStore.setState({ playing: true });

		render(<SpotifyEmbed spotifyId={withBandcamp} visible hasFallback={false} />);

		await vi.waitFor(() => expect(useMusicStore.getState().playing).toBe(false));
	});

	it("loads Spotify's player again when the music is turned on after it failed to load", async () => {
		vi.mocked(loadSpotifyApi).mockRejectedValueOnce(new Error("blocked"));
		useMusicStore.setState({ playing: true });
		render(<SpotifyEmbed spotifyId={withoutBandcamp} visible hasFallback={false} />);
		await vi.waitFor(() => expect(useMusicStore.getState().playing).toBe(false));

		act(() => useMusicStore.getState().setPlaying(true));

		await vi.waitFor(() => expect(listeners.has(SpotifyEvent.PlaybackUpdate)).toBe(true));
		expect(loadSpotifyApi).toHaveBeenCalledTimes(2);
	});

	it("does not send Spotify's own report of playing back to it as a request", async () => {
		await showPreview(withoutBandcamp, false);

		report(30_000, 0);

		expect(useMusicStore.getState().playing).toBe(true);
		expect(commands.play).not.toHaveBeenCalled();
		expect(commands.resume).not.toHaveBeenCalled();
	});

	it("keeps the music on when Spotify cannot be loaded but a Bandcamp player offers the track", async () => {
		const failed = Promise.reject(new Error("blocked"));
		vi.mocked(loadSpotifyApi).mockReturnValueOnce(failed);
		useMusicStore.setState({
			foundTrackIds: [spotifyTrackId(withBandcamp)],
			selectedTrackId: spotifyTrackId(withBandcamp),
			spotifyPreview: true,
			playing: true,
		});

		render(<SpotifyEmbed spotifyId={withBandcamp} visible hasFallback />);
		await failed.catch(() => undefined);

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("moves on at the end of a preview although a Bandcamp player offers the full track", async () => {
		await playPreviewToTheEnd(withBandcamp);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(spotifyTrackId(withBandcamp));
	});

	it("moves on at the end of a preview with no Bandcamp copy", async () => {
		await playPreviewToTheEnd(withoutBandcamp);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(spotifyTrackId(withoutBandcamp));
	});

	it("turns the music on when the visitor presses play inside Spotify's player", async () => {
		await showPreview(withoutBandcamp, false);

		report(30_000, 0);

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("starts timing the listening once Spotify plays rather than while it buffers", async () => {
		const playing = vi.fn();
		const stop = onSpotifyPlaying(playing);
		await showPreview(withoutBandcamp, true);

		report(30_000, 0, true);
		const whileBuffering = playing.mock.calls.length;
		report(30_000, 100);
		stop();

		expect(whileBuffering).toBe(0);
		expect(playing).toHaveBeenCalledOnce();
	});

	it("still sends later changes to Spotify after a store listener threw on one of its reports", async () => {
		await showPreview(withoutBandcamp, false);
		const unsubscribe = useMusicStore.subscribe(() => {
			throw new Error("A listener failed.");
		});
		expect(() => report(30_000, 0)).toThrow("A listener failed.");
		unsubscribe();

		act(() => useMusicStore.getState().setPlaying(false));

		expect(commands.pause).toHaveBeenCalledOnce();
	});

	it("moves on at the end of a preview started inside Spotify's player", async () => {
		await showPreview(withoutBandcamp, false);
		report(30_000, 0);

		report(30_000, 30_000);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(spotifyTrackId(withoutBandcamp));
	});

	it("turns the music off rather than moving on when Spotify is paused just before the end", async () => {
		await showPreview(withoutBandcamp, true);
		report(200_000, 198_600);

		reportPaused(200_000, 199_000);

		expect(useMusicStore.getState().playing).toBe(false);
		expect(useMusicStore.getState().selectedTrackId).toBe(spotifyTrackId(withoutBandcamp));
	});

	it("moves on when a full track stops a little short of its end and jumps back to the start", async () => {
		await showPreview(withoutBandcamp, true);
		report(200_000, 198_200);
		reportPaused(200_000, 199_000);

		reportPaused(200_000, 0);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(spotifyTrackId(withoutBandcamp));
		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("stays on the track when Spotify is paused near the end and later sought back to the start", async () => {
		await showPreview(withoutBandcamp, true);
		let clock = 0;
		vi.spyOn(performance, "now").mockImplementation(() => clock);
		report(200_000, 197_600);
		reportPaused(200_000, 198_000);
		clock = 5000;

		reportPaused(200_000, 0);

		expect(useMusicStore.getState().selectedTrackId).toBe(spotifyTrackId(withoutBandcamp));
		expect(commands.resume).not.toHaveBeenCalled();
	});

	it("pauses Spotify for the Bandcamp player without turning the music off", async () => {
		await showPreview(withBandcamp, true);
		report(30_000, 1000);

		act(() => makeWayForBandcamp());
		report(30_000, 1200);
		reportPaused(30_000, 1300);

		expect(commands.pause).toHaveBeenCalledOnce();
		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("follows Spotify's own pause again once it plays after making way for Bandcamp", async () => {
		await showPreview(withBandcamp, true);
		report(30_000, 1000);
		act(() => makeWayForBandcamp());
		reportPaused(30_000, 1300);
		report(30_000, 1400);

		reportPaused(30_000, 1600);

		expect(useMusicStore.getState().playing).toBe(false);
	});

	it("does not pause Spotify for the Bandcamp player while the music is off", async () => {
		await showPreview(withBandcamp, false);

		act(() => makeWayForBandcamp());

		expect(commands.pause).not.toHaveBeenCalled();
	});

	it("turns the music off when Spotify never starts playing", async () => {
		vi.useFakeTimers();
		await showPreview(withoutBandcamp, true);

		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		expect(useMusicStore.getState().playing).toBe(false);
		expect(commands.pause).toHaveBeenCalledOnce();
	});

	it("turns the music on when the visitor presses play inside Spotify's player after it never started", async () => {
		vi.useFakeTimers();
		await showPreview(withoutBandcamp, true);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		report(30_000, 0);

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("moves on at the end of a track started inside Spotify's player after it never started", async () => {
		vi.useFakeTimers();
		await showPreview(withoutBandcamp, true);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));
		report(30_000, 0);

		report(30_000, 30_000);

		expect(useMusicStore.getState().selectedTrackId).not.toBe(spotifyTrackId(withoutBandcamp));
	});

	it("follows Spotify's own play button after the music was turned on and off before Spotify started", async () => {
		await showPreview(withoutBandcamp, false);
		act(() => useMusicStore.getState().setPlaying(true));
		act(() => useMusicStore.getState().setPlaying(false));

		report(30_000, 0);

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("keeps the music on once Spotify reports playing before the start deadline", async () => {
		vi.useFakeTimers();
		await showPreview(withoutBandcamp, true);
		report(30_000, 0, true);

		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("keeps the music on when Spotify never starts but a Bandcamp player offers the track", async () => {
		vi.useFakeTimers();
		await showPreview(withBandcamp, true);

		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("drops the start deadline when the player goes", async () => {
		vi.useFakeTimers();
		const { unmount } = await showPreview(withoutBandcamp, true);

		unmount();
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("gives Spotify a fresh start deadline when the track changes", async () => {
		vi.useFakeTimers();
		const halfway = inMilliseconds(musicSettings.spotifyStartTimeout) / 2;
		const { rerender } = await showPreview(withoutBandcamp, true);
		act(() => void vi.advanceTimersByTime(halfway));
		listeners.clear();

		rerender(<SpotifyEmbed spotifyId={withBandcamp} visible hasFallback={false} />);
		await vi.waitFor(() => expect(listeners.has(SpotifyEvent.PlaybackUpdate)).toBe(true));
		act(() => void vi.advanceTimersByTime(halfway + 1000));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("starts the deadline again when the music is turned off and on", async () => {
		vi.useFakeTimers();
		const halfway = inMilliseconds(musicSettings.spotifyStartTimeout) / 2;
		await showPreview(withoutBandcamp, true);
		act(() => void vi.advanceTimersByTime(halfway));
		act(() => useMusicStore.getState().setPlaying(false));
		act(() => void vi.advanceTimersByTime(1000));

		act(() => useMusicStore.getState().setPlaying(true));
		act(() => void vi.advanceTimersByTime(halfway + 1000));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("gives Spotify the full start deadline again each time the music is turned on", async () => {
		vi.useFakeTimers();
		await showPreview(withoutBandcamp, false);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout)));

		act(() => useMusicStore.getState().setPlaying(true));
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.spotifyStartTimeout) - 1));

		expect(useMusicStore.getState().playing).toBe(true);
	});

	it("loads Spotify's player again when the visitor returns from logging in", async () => {
		await showPreview(withoutBandcamp, true);
		const stayOnPage = (event: Event): void => event.preventDefault();
		document.addEventListener("click", stayOnPage);
		onTestFinished(() => document.removeEventListener("click", stayOnPage));
		await user.click(screen.getByRole("link", { name: "Log in to Spotify" }));

		act(() => void window.dispatchEvent(new Event("focus")));

		await vi.waitFor(() => expect(loadSpotifyApi).toHaveBeenCalledTimes(2));
	});

	it("destroys a controller that Spotify hands over after the player has gone", async () => {
		let handOver: ((controller: SpotifyController) => void) | undefined;
		vi.mocked(loadSpotifyApi).mockResolvedValueOnce({
			createController: (_element, _options, callback) => {
				handOver = callback;
			},
		});
		const late = { ...commands, seek: vi.fn(), destroy: vi.fn(), addListener: vi.fn() };
		const { unmount } = render(<SpotifyEmbed spotifyId={withoutBandcamp} visible hasFallback={false} />);
		await vi.waitFor(() => expect(handOver).toBeDefined());
		unmount();

		handOver?.(late);

		expect(late.destroy).toHaveBeenCalledOnce();
		expect(late.addListener).not.toHaveBeenCalled();
	});
});
