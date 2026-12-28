import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { MusicNoteIcon } from "@/components/ui/MusicNoteIcon";
import { TrackSource } from "@/types/Music";
import { type AudioStubs, FakeAudioContext, stubAudio } from "../test/fakeAudio";
import { countLoads } from "../test/frameLoads";
import { partsInOrder } from "../test/patterns";
import { handoverTrack } from "../test/tracks";
import { bandcampPlayerUrl } from "./bandcampPlayerUrl";
import { catalogue, defaultTrack, hiddenTracks } from "./catalogue";
import { MusicControl } from "./MusicControl";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import { onSpotifyMakeWay } from "./spotifyPlayback";

vi.mock("./spotifyApi", () => ({ loadSpotifyApi: () => new Promise(() => undefined) }));

const [firstHidden] = hiddenTracks([]);
const firstSpotify = catalogue.find((track) => track.source === TrackSource.Spotify);
if (firstHidden === undefined || firstSpotify === undefined)
	throw new Error("The catalogue needs a hidden track and a Spotify track.");

const handover = handoverTrack();
const handoverPlayer = `Bandcamp player: ${handover.title}`;
const otherHandover = catalogue.find((track) => track !== handover && track.source === TrackSource.Spotify && track.bandcamp);
if (otherHandover?.source !== TrackSource.Spotify || otherHandover.bandcamp === undefined)
	throw new Error("The catalogue needs two tracks with a Bandcamp copy.");
const otherCopy = otherHandover.bandcamp;

function selectHandoverAfterPreviews(): void {
	act(() => void useMusicStore.setState({ foundTrackIds: [handover.id], selectedTrackId: handover.id, spotifyPreview: true }));
}

function tabInto(frame: HTMLElement): void {
	act(() => {
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
		frame.focus();
		window.dispatchEvent(new Event("blur"));
	});
}

function pressBandcamp(frame: HTMLElement): void {
	act(() => {
		frame.focus();
		window.dispatchEvent(new Event("blur"));
	});
}

// Testing Library's user events wait on a timer of their own, which fake timers never run, so the arrow key is played
// as a browser plays it: a key down, a click on the next radio, and a key up there. Fake timers then let a test look at
// the list before a track chosen this way has settled.
interface OpenList {
	radios: HTMLElement[];
	checked: number;
	unmount: () => void;
}

async function openListWithThreeTracks(user: UserEvent): Promise<OpenList> {
	act(() => {
		useMusicStore.getState().trackFound();
		useMusicStore.getState().trackFound();
	});
	const { unmount } = render(<MusicControl />);
	await user.click(screen.getByRole("button", { name: "Track list" }));
	const radios = await screen.findAllByRole("radio");
	vi.useFakeTimers();
	return { radios, checked: radios.findIndex((radio) => radio.matches(":checked")), unmount };
}

function pressArrowDown(from: HTMLElement, to: HTMLElement): void {
	fireEvent.keyDown(from, { key: "ArrowDown" });
	fireEvent.click(to);
	fireEvent.keyUp(to, { key: "ArrowDown" });
}

function recordSelections(): string[] {
	const selections: string[] = [];
	onTestFinished(useMusicStore.subscribe((state, previous) => {
		if (state.selectedTrackId !== previous.selectedTrackId)
			selections.push(state.selectedTrackId);
	}));
	return selections;
}

// The markup the music icon draws in one state, rendered on its own so a test can tell which state a button shows.
function iconMarkup(crossedOut: boolean): string {
	const { container, unmount } = render(<MusicNoteIcon crossedOut={crossedOut} />, { container: document.createElement("div") });
	const markup = container.innerHTML;
	unmount();
	return markup;
}

function radioAfter(radios: HTMLElement[], index: number, steps: number): HTMLElement {
	const radio = radios[(index + steps) % radios.length];
	if (!radio)
		throw new Error("The track list has no radios.");
	return radio;
}

function findUpToFirstSpotify(): void {
	act(() => {
		for (const track of hiddenTracks([])) {
			useMusicStore.getState().trackFound(() => 0);
			if (track === firstSpotify)
				break;
		}
	});
}

describe("MusicControl", () => {
	let user: UserEvent;
	let audio: AudioStubs;

	beforeEach(() => {
		user = userEvent.setup();
		audio = stubAudio();
		useMusicStore.getState().reset();
	});

	it("starts with the music paused", () => {
		const { container } = render(<MusicControl />);

		expect(screen.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "false");
		expect(container.querySelector("audio")?.paused).toBe(true);
	});

	it("sits in a landmark of its own, so screen readers can move to it", () => {
		render(<MusicControl />);

		const landmark = screen.getByRole("complementary", { name: "Music" });

		expect(landmark).toContainElement(screen.getByRole("button", { name: "Play music" }));
	});

	it("plays and pauses when the music icon is pressed", async () => {
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });

		await user.click(toggle);
		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "true"));

		await user.click(toggle);
		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "false"));
	});

	it("lists found tracks and hides the titles of the rest", async () => {
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Track list" }));

		expect(await screen.findByRole("radio", { name: partsInOrder(defaultTrack.title) })).toBeChecked();
		expect(screen.getByText(/more tunes? still hidden in the forest/)).toBeInTheDocument();
		expect(screen.queryByText(firstHidden.title)).not.toBeInTheDocument();
	});

	it("selects a found track", async () => {
		act(() => void useMusicStore.getState().trackFound());
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));

		await user.click(await screen.findByRole("radio", { name: partsInOrder(firstHidden.title) }));

		await waitFor(() => expect(useMusicStore.getState().selectedTrackId).toBe(firstHidden.id));
	});

	it("plays an mp3 chosen while the music is on through Spotify's own player", async () => {
		findUpToFirstSpotify();
		act(() => void useMusicStore.setState({ selectedTrackId: firstSpotify.id, playing: true }));
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));

		await user.click(await screen.findByRole("radio", { name: partsInOrder(defaultTrack.title) }));

		await waitFor(() => expect(audio.play).toHaveBeenCalled());
		expect(screen.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true");
	});

	it("starts a track chosen with the arrow keys only once the choice settles", async () => {
		const { radios, checked } = await openListWithThreeTracks(user);
		const selections = recordSelections();
		const passed = radioAfter(radios, checked, 1);
		const target = radioAfter(radios, checked, 2);

		pressArrowDown(radioAfter(radios, checked, 0), passed);
		pressArrowDown(passed, target);
		const beforeSettling = [...selections];
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.keyboardSettle)));

		expect(beforeSettling).toEqual([]);
		expect(selections).toEqual([target.getAttribute("value")]);
	});

	it("shows a track chosen with the arrow keys as chosen while it settles", async () => {
		const { radios, checked } = await openListWithThreeTracks(user);

		pressArrowDown(radioAfter(radios, checked, 0), radioAfter(radios, checked, 1));

		expect(radioAfter(radios, checked, 1)).toBeChecked();
		expect(radios[checked]).not.toBeChecked();
	});

	it("starts a clicked track at once and drops a choice made with the arrow keys", async () => {
		const { radios, checked } = await openListWithThreeTracks(user);
		const selections = recordSelections();
		pressArrowDown(radioAfter(radios, checked, 0), radioAfter(radios, checked, 1));
		const clicked = radioAfter(radios, checked, 2);

		fireEvent.click(clicked);
		const beforeSettling = [...selections];
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.keyboardSettle)));

		expect(beforeSettling).toEqual([clicked.getAttribute("value")]);
		expect(selections).toEqual([clicked.getAttribute("value")]);
	});

	it("starts a track chosen with the space bar at once", async () => {
		const { radios, checked } = await openListWithThreeTracks(user);
		const selections = recordSelections();
		const target = radioAfter(radios, checked, 1);

		fireEvent.keyDown(target, { key: " " });
		fireEvent.click(target);
		fireEvent.keyUp(target, { key: " " });

		expect(selections).toEqual([target.getAttribute("value")]);
	});

	it("drops a track chosen with the arrow keys when the player goes before the choice settles", async () => {
		const { radios, checked, unmount } = await openListWithThreeTracks(user);
		const selections = recordSelections();
		pressArrowDown(radioAfter(radios, checked, 0), radioAfter(radios, checked, 1));

		unmount();
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.keyboardSettle)));

		expect(selections).toEqual([]);
	});

	it("changes the volume with the slider", async () => {
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));

		fireEvent.change(await screen.findByRole("slider", { name: "Volume" }), { target: { value: "0.3" } });

		await waitFor(() => expect(useMusicStore.getState().volume).toBe(0.3));
	});

	it("keeps the note about Spotify availability and cookies behind an info button", async () => {
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		const info = await screen.findByRole("button", { name: "About the Spotify and Bandcamp players" });
		const note = screen.getByText(/Availability of Spotify tracks may vary by browser or listener\./);
		expect(note).not.toBeVisible();

		await user.click(info);

		await waitFor(() => expect(info).toHaveAttribute("aria-expanded", "true"));
		expect(note).toBeVisible();
		expect(note).toHaveTextContent(/which may set its own cookies\./);
	});

	it("closes the track list with Escape and returns focus to its button", async () => {
		render(<MusicControl />);
		const listButton = screen.getByRole("button", { name: "Track list" });
		await user.click(listButton);
		await screen.findByRole("region", { name: "Music discovered in the forest" });

		await user.keyboard("{Escape}");

		await waitFor(() => expect(listButton).toHaveAttribute("aria-expanded", "false"));
		expect(listButton).toHaveFocus();
	});

	it("closes only the player notes with Escape when they are open inside the track list", async () => {
		findUpToFirstSpotify();
		render(<MusicControl />);
		const listButton = screen.getByRole("button", { name: "Track list" });
		await user.click(listButton);
		const info = await screen.findByRole("button", { name: "About the Spotify and Bandcamp players" });
		await user.click(info);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(info).toHaveAttribute("aria-expanded", "false"));
		expect(listButton).toHaveAttribute("aria-expanded", "true");
		expect(info).toHaveFocus();
	});

	it("closes the player notes with the track list, so Escape later closes the notes before the list", async () => {
		findUpToFirstSpotify();
		render(<MusicControl />);
		const listButton = screen.getByRole("button", { name: "Track list" });
		await user.click(listButton);
		const info = await screen.findByRole("button", { name: "About the Spotify and Bandcamp players" });
		await user.click(info);
		listButton.focus();
		await user.keyboard("{Enter}");
		await waitFor(() => expect(listButton).toHaveAttribute("aria-expanded", "false"));
		const notesWhileHidden = info.getAttribute("aria-expanded");

		await user.keyboard("{Enter}");
		await waitFor(() => expect(listButton).toHaveAttribute("aria-expanded", "true"));
		await user.click(info);
		await user.keyboard("{Escape}");

		expect(notesWhileHidden).toBe("false");
		await waitFor(() => expect(info).toHaveAttribute("aria-expanded", "false"));
		expect(listButton).toHaveAttribute("aria-expanded", "true");
	});

	it("tells screen readers how many new tunes are in the track list", () => {
		act(() => void useMusicStore.getState().trackFound());

		render(<MusicControl />);

		expect(screen.getByRole("button", { name: "Play music" })).toHaveAccessibleDescription("1 new tune in the track list");
	});

	it("announces the volume as a percentage", async () => {
		act(() => void useMusicStore.getState().setVolume(0.6));
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Track list" }));

		expect(await screen.findByRole("slider", { name: "Volume" })).toHaveAttribute("aria-valuetext", "60%");
	});

	it("clears the new-tune badge when the track list opens", async () => {
		act(() => void useMusicStore.getState().trackFound());
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		expect(toggle).toHaveAttribute("data-unseen", "true");

		await user.click(screen.getByRole("button", { name: "Track list" }));

		await waitFor(() => expect(toggle).toHaveAttribute("data-unseen", "false"));
	});

	it("describes what each button will do in its hover tooltip", async () => {
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		const listButton = screen.getByRole("button", { name: "Track list" });
		expect(toggle).toHaveAttribute("data-label", "Play music");
		expect(listButton).toHaveAttribute("data-label", "Show track list");

		await user.click(listButton);

		await waitFor(() => expect(listButton).toHaveAttribute("data-label", "Hide track list"));
	});

	it("describes what Feck Off AI mode does in its tooltip and to screen readers", async () => {
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Track list" }));

		const feckOffAi = await screen.findByRole("button", { name: "Feck Off AI" });
		expect(feckOffAi).toHaveAccessibleDescription(/^Excludes AI-generated tunes/);
		expect(feckOffAi).toHaveAttribute("data-label", expect.stringMatching(/^Feck Off AI mode is off and AI-generated tunes are included/));
	});

	it("leaves AI tunes out of the track list while Feck Off AI mode is on", async () => {
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));

		await user.click(await screen.findByRole("button", { name: "Feck Off AI" }));

		await waitFor(() => expect(screen.getByRole("button", { name: "Feck Off AI" })).toHaveAttribute("aria-pressed", "true"));
		expect(screen.queryByRole("radio", { name: partsInOrder(defaultTrack.title) })).not.toBeInTheDocument();
		expect(screen.getByRole("radio", { name: partsInOrder(firstSpotify.title) })).toBeChecked();
	});

	it("shows the play and track list tooltips as soon as a finger touches each button", () => {
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		const listButton = screen.getByRole("button", { name: "Track list" });

		fireEvent.pointerDown(toggle, { pointerType: "touch" });
		fireEvent.pointerDown(listButton, { pointerType: "touch" });

		expect(toggle).toHaveAttribute("data-touch-tooltip", "true");
		expect(listButton).toHaveAttribute("data-touch-tooltip", "true");
	});

	it("adds the count of new tunes to the play button's tooltip until they are seen", async () => {
		act(() => void useMusicStore.getState().trackFound());
		act(() => void useMusicStore.getState().trackFound());
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		expect(toggle).toHaveAttribute("data-label", "Play music\n2 new tunes in the track list");

		await user.click(screen.getByRole("button", { name: "Track list" }));

		await waitFor(() => expect(toggle).toHaveAttribute("data-label", "Play music"));
	});

	it("marks each track with where it plays from", async () => {
		findUpToFirstSpotify();
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Track list" }));

		expect(await screen.findByRole("radio", { name: /Night Ride through the Forest.*MP3/ })).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: partsInOrder(firstSpotify.title, "Spotify") })).toBeInTheDocument();
	});

	it("shows the volume only while an mp3 is selected", async () => {
		findUpToFirstSpotify();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		expect(await screen.findByRole("slider", { name: "Volume" })).toBeInTheDocument();

		await user.click(screen.getByRole("radio", { name: partsInOrder(firstSpotify.title) }));

		await waitFor(() => expect(screen.queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument());
	});

	it("moves on to another found tune when one ends", async () => {
		act(() => void useMusicStore.getState().trackFound());
		const { container } = render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const audio = container.querySelector("audio");

		act(() => void audio?.dispatchEvent(new Event("ended")));

		await waitFor(() => expect(useMusicStore.getState().selectedTrackId).toBe(firstHidden.id));
	});

	it("turns the music back on, with the audio running, when the lock screen plays the mp3 it paused", async () => {
		const { container } = render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		await user.click(toggle);
		const element = container.querySelector("audio");
		act(() => void element?.dispatchEvent(new Event("pause")));
		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "false"));

		act(() => void element?.dispatchEvent(new Event("play")));

		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "true"));
		expect(FakeAudioContext.instances[0]?.suspended).toBe(false);
	});

	it("pauses the mp3 again, leaving the music off, when the lock screen plays it while a Spotify track is selected", async () => {
		findUpToFirstSpotify();
		const { container } = render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		await user.click(toggle);
		const element = container.querySelector("audio");
		act(() => void element?.dispatchEvent(new Event("pause")));
		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "false"));
		act(() => useMusicStore.getState().select(firstSpotify.id));
		audio.pause.mockClear();

		act(() => {
			if (element)
				Object.defineProperty(element, "paused", { value: false });
			element?.dispatchEvent(new Event("play"));
		});

		await waitFor(() => expect(audio.pause).toHaveBeenCalledOnce());
		expect(useMusicStore.getState().playing).toBe(false);
		expect(FakeAudioContext.instances[0]?.suspended).toBe(true);
	});

	it("crosses out the music icon while the music is off", async () => {
		const crossedOut = iconMarkup(true);
		const plain = iconMarkup(false);
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		expect(crossedOut).not.toBe(plain);
		expect(toggle).toContainHTML(crossedOut);

		await user.click(toggle);

		await waitFor(() => expect(toggle).toContainHTML(plain));
		expect(toggle).not.toContainHTML(crossedOut);
	});

	it("loads the Spotify player only once the music is turned on, and keeps it after a pause", async () => {
		selectHandoverAfterPreviews();
		const { container } = render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		const spotifyPlayer = (): Element | null => container.querySelector("[aria-label='Spotify player']");
		const loadedBefore = spotifyPlayer();

		await user.click(toggle);
		await screen.findByRole("group", { name: "Spotify player" });
		await user.click(toggle);

		expect(loadedBefore).toBeNull();
		await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "false"));
		expect(spotifyPlayer()).toBeInTheDocument();
	});

	it("offers the Bandcamp player beside Spotify once Spotify has played a preview", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Play music" }));

		expect(await screen.findByTitle(handoverPlayer)).toHaveAttribute("src", bandcampPlayerUrl(handover.bandcamp));
		expect(screen.getByText("Press play to hear the full track from Bandcamp.")).toBeInTheDocument();
		expect(screen.getByRole("group", { name: "Spotify player" })).toBeInTheDocument();
	});

	it("removes the Spotify player and the hint once the Bandcamp player is pressed", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);

		act(() => {
			bandcamp.focus();
			window.dispatchEvent(new Event("blur"));
		});

		await waitFor(() => expect(screen.queryByRole("group", { name: "Spotify player" })).not.toBeInTheDocument());
		expect(useMusicStore.getState().bandcampActive).toBe(true);
		expect(screen.getByTitle(handoverPlayer)).toBeInTheDocument();
		expect(screen.queryByText("Press play to hear the full track from Bandcamp.")).not.toBeInTheDocument();
	});

	it("removes the Bandcamp player when the music is turned off with the track list closed", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		await user.click(toggle);
		await screen.findByTitle(handoverPlayer);

		await user.click(toggle);

		await waitFor(() => expect(screen.queryByTitle(handoverPlayer)).not.toBeInTheDocument());
	});

	it("keeps offering the Bandcamp player in the open track list after Spotify is paused", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		await user.click(screen.getByRole("button", { name: "Play music" }));
		await screen.findByTitle(handoverPlayer);

		act(() => useMusicStore.getState().setPlaying(false));

		await waitFor(() => expect(screen.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "false"));
		expect(screen.getByTitle(handoverPlayer)).toBeInTheDocument();
	});

	it("notices a press on the Bandcamp player made straight after one on the Spotify player", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		act(() => void window.dispatchEvent(new Event("blur")));

		act(() => bandcamp.focus());

		await waitFor(() => expect(useMusicStore.getState().bandcampActive).toBe(true));
	});

	it("does not treat tabbing into the Bandcamp player as a press", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		vi.useFakeTimers();

		act(() => {
			window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
			bandcamp.focus();
			window.dispatchEvent(new Event("blur"));
		});
		act(() => void vi.advanceTimersByTime(1000));

		expect(document.activeElement).toBe(bandcamp);
		expect(useMusicStore.getState().bandcampActive).toBe(false);
		expect(screen.getByRole("group", { name: "Spotify player" })).toBeInTheDocument();
	});

	it("asks Spotify to make way, without making Bandcamp active, once keyboard focus stays on the Bandcamp player", async () => {
		const makeWay = vi.fn();
		onTestFinished(onSpotifyMakeWay(makeWay));
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		vi.useFakeTimers();

		tabInto(bandcamp);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) - 1));
		const beforeTheDelay = makeWay.mock.calls.length;
		act(() => void vi.advanceTimersByTime(1000));

		expect(beforeTheDelay).toBe(0);
		expect(makeWay).toHaveBeenCalledOnce();
		expect(useMusicStore.getState().bandcampActive).toBe(false);
	});

	it("leaves Spotify playing when keyboard focus tabs past the Bandcamp player", async () => {
		const makeWay = vi.fn();
		onTestFinished(onSpotifyMakeWay(makeWay));
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		const toggle = screen.getByRole("button", { name: "Play music" });
		await user.click(toggle);
		const bandcamp = await screen.findByTitle(handoverPlayer);
		vi.useFakeTimers();
		tabInto(bandcamp);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) / 2));

		act(() => {
			toggle.focus();
			window.dispatchEvent(new Event("focus"));
		});
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) * 2));

		expect(makeWay).not.toHaveBeenCalled();
		expect(useMusicStore.getState().bandcampActive).toBe(false);
	});

	it("leaves Spotify playing when keyboard focus moves on from the Bandcamp player into another frame", async () => {
		const makeWay = vi.fn();
		onTestFinished(onSpotifyMakeWay(makeWay));
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		const otherFrame = document.body.appendChild(document.createElement("iframe"));
		onTestFinished(() => otherFrame.remove());
		vi.useFakeTimers();
		tabInto(bandcamp);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) / 2));

		act(() => otherFrame.focus());
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause) * 2));

		expect(makeWay).not.toHaveBeenCalled();
		expect(useMusicStore.getState().bandcampActive).toBe(false);
	});

	it("reloads a Bandcamp player that took keyboard focus to silence it when the music is turned off", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		vi.useFakeTimers();
		tabInto(bandcamp);
		act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.bandcampFocusPause)));
		const loads = countLoads(bandcamp);

		act(() => useMusicStore.getState().setPlaying(false));

		expect(loads()).toBe(1);
		expect(bandcamp).toHaveAttribute("src", bandcampPlayerUrl(handover.bandcamp));
	});

	it("reloads the pressed Bandcamp player to silence it when the music is turned off", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		pressBandcamp(bandcamp);
		await waitFor(() => expect(useMusicStore.getState().bandcampActive).toBe(true));
		const loads = countLoads(bandcamp);

		act(() => useMusicStore.getState().setPlaying(false));

		await waitFor(() => expect(loads()).toBe(1));
		expect(bandcamp).toHaveAttribute("src", bandcampPlayerUrl(handover.bandcamp));
	});

	it("loads the next track's Bandcamp player once when the track changes after a press", async () => {
		act(() => void useMusicStore.setState({
			foundTrackIds: [handover.id, otherHandover.id],
			selectedTrackId: handover.id,
			spotifyPreview: true,
		}));
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		pressBandcamp(bandcamp);
		await waitFor(() => expect(useMusicStore.getState().bandcampActive).toBe(true));
		const loads = countLoads(bandcamp);

		act(() => useMusicStore.getState().select(otherHandover.id));

		await waitFor(() => expect(bandcamp).toHaveAttribute("src", bandcampPlayerUrl(otherCopy)));
		expect(loads()).toBe(1);
	});

	it("keeps the active Bandcamp player when the track already playing is chosen again", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);
		pressBandcamp(bandcamp);
		await waitFor(() => expect(useMusicStore.getState().bandcampActive).toBe(true));
		const loads = countLoads(bandcamp);

		act(() => useMusicStore.getState().select(handover.id));

		expect(useMusicStore.getState().bandcampActive).toBe(true);
		expect(screen.queryByRole("group", { name: "Spotify player" })).not.toBeInTheDocument();
		expect(loads()).toBe(0);
	});

	it("keeps the active Bandcamp player when another tab hears Spotify in full", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Play music" }));
		pressBandcamp(await screen.findByTitle(handoverPlayer));
		await waitFor(() => expect(useMusicStore.getState().bandcampActive).toBe(true));

		act(() => useMusicStore.getState().setSpotifyPreview(false));

		expect(screen.getByTitle(handoverPlayer)).toBeInTheDocument();
		expect(screen.queryByRole("group", { name: "Spotify player" })).not.toBeInTheDocument();
	});

	it("turns the music on when the Bandcamp player is pressed while it is off", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);
		await user.click(screen.getByRole("button", { name: "Track list" }));
		const bandcamp = await screen.findByTitle(handoverPlayer);

		act(() => {
			bandcamp.focus();
			window.dispatchEvent(new Event("blur"));
		});

		await waitFor(() => expect(screen.getByRole("button", { name: "Play music" })).toHaveAttribute("aria-pressed", "true"));
		expect(screen.queryByRole("group", { name: "Spotify player" })).not.toBeInTheDocument();
	});

	it("marks a track that plays from Bandcamp and hides the volume", async () => {
		selectHandoverAfterPreviews();
		render(<MusicControl />);

		await user.click(screen.getByRole("button", { name: "Track list" }));

		expect(await screen.findByRole("radio", { name: partsInOrder(handover.title, "Bandcamp") })).toBeChecked();
		expect(screen.queryByRole("slider", { name: "Volume" })).not.toBeInTheDocument();
	});
});
