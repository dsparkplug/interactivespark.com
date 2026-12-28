import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TrackSource } from "@/types/Music";
import { stubAudio } from "../test/fakeAudio";
import { stubMatchMedia } from "../test/matchMedia";
import { handoverTrack } from "../test/tracks";
import { catalogue } from "./catalogue";
import { MusicControl } from "./MusicControl";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import { reportSpotifyPlaying } from "./spotifyPlayback";

vi.mock("./spotifyApi", () => ({ loadSpotifyApi: () => new Promise(() => undefined) }));

const handover = handoverTrack();
const otherHandover = catalogue.find((track) => track !== handover && track.source === TrackSource.Spotify && track.bandcamp);
if (otherHandover === undefined)
	throw new Error("The catalogue needs two tracks with a Bandcamp copy.");
const otherId = otherHandover.id;

function stubScreen(small: boolean): void {
	stubMatchMedia((query) => small && query.includes("max-width"));
}

function playPreview(): void {
	act(() => void useMusicStore.setState({
		foundTrackIds: [handover.id, otherId],
		selectedTrackId: handover.id,
		spotifyPreview: true,
		playing: true,
	}));
}

function spotifyStarts(): void {
	act(() => reportSpotifyPlaying());
}

function waitOutDelay(): void {
	act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.playerCollapseDelay)));
}

function bandcampFrame(title = handover.title): HTMLElement {
	return screen.getByTitle(`Bandcamp player: ${title}`);
}

function expandButton(): HTMLElement {
	return screen.getByRole("button", { name: "Bandcamp player" });
}

describe("player collapse", () => {
	beforeEach(() => {
		stubAudio();
		stubScreen(true);
		useMusicStore.getState().reset();
		vi.useFakeTimers();
	});

	it("hides the Bandcamp player and preview note once Spotify has played for the delay", () => {
		playPreview();
		render(<MusicControl />);
		spotifyStarts();

		waitOutDelay();

		expect(bandcampFrame()).not.toBeVisible();
		expect(screen.getByText(/Spotify is playing a preview/)).not.toBeVisible();
		expect(screen.getByRole("group", { name: "Spotify player" })).toBeVisible();
	});

	it("keeps Bandcamp on screen while Spotify has not reported playing", () => {
		playPreview();
		render(<MusicControl />);

		waitOutDelay();

		expect(bandcampFrame()).toBeVisible();
		expect(screen.queryByRole("button", { name: "Bandcamp player" })).not.toBeInTheDocument();
	});

	it("keeps the players expanded after the plus button is pressed", () => {
		playPreview();
		render(<MusicControl />);
		spotifyStarts();
		waitOutDelay();

		fireEvent.click(expandButton());
		waitOutDelay();

		expect(bandcampFrame()).toBeVisible();
		expect(expandButton()).toHaveAttribute("aria-expanded", "true");
	});

	it("shows both players again when the track changes", () => {
		playPreview();
		render(<MusicControl />);
		spotifyStarts();
		waitOutDelay();

		act(() => useMusicStore.getState().select(otherId));

		expect(bandcampFrame(otherHandover.title)).toBeVisible();
	});

	it("shows both players again when the music is turned off", () => {
		playPreview();
		act(() => useMusicStore.getState().setPanelOpen(true));
		render(<MusicControl />);
		spotifyStarts();
		waitOutDelay();

		act(() => useMusicStore.getState().setPlaying(false));

		expect(bandcampFrame()).toBeVisible();
	});

	it("waits while focus is on the preview note's link", () => {
		playPreview();
		render(<MusicControl />);
		spotifyStarts();
		const link = screen.getByRole("link", { name: "Log in to Spotify" });
		act(() => link.focus());

		waitOutDelay();
		expect(bandcampFrame()).toBeVisible();

		act(() => link.blur());
		waitOutDelay();
		expect(bandcampFrame()).not.toBeVisible();
	});

	it("leaves Bandcamp on screen once keyboard focus has made Spotify give way", () => {
		playPreview();
		render(<MusicControl />);
		spotifyStarts();
		const frame = bandcampFrame();
		act(() => {
			window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
			frame.focus();
			window.dispatchEvent(new Event("blur"));
		});
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) + 250));
		act(() => frame.blur());

		waitOutDelay();

		expect(frame).toBeVisible();
	});

	it("does not collapse on a larger screen", () => {
		stubScreen(false);
		playPreview();
		render(<MusicControl />);
		spotifyStarts();

		waitOutDelay();

		expect(bandcampFrame()).toBeVisible();
		expect(screen.queryByRole("button", { name: "Bandcamp player" })).not.toBeInTheDocument();
	});
});
