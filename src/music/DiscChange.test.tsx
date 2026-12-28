import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defaultTrack } from "./catalogue";
import { DiscChange } from "./DiscChange";
import { discChangeMinimum, inMilliseconds, musicSettings, musicSettingsSchema } from "./musicSettings";
import { useMusicStore } from "./musicStore";

function playFromGramophone(): void {
	useMusicStore.getState().offer(defaultTrack.id);
	useMusicStore.getState().playOffered();
}

describe("DiscChange", () => {
	beforeEach(() => {
		useMusicStore.getState().reset();
	});

	it("shows nothing until a tune is played from a gramophone", () => {
		render(<DiscChange />);

		expect(screen.queryByText("Now playing")).not.toBeInTheDocument();
	});

	it("names the tune that is now playing", async () => {
		render(<DiscChange />);

		act(playFromGramophone);

		expect(await screen.findByText("Now playing")).toBeInTheDocument();
		expect(screen.getByText(defaultTrack.title)).toBeInTheDocument();
	});

	it("times its fade from the configured duration", async () => {
		render(<DiscChange />);

		act(playFromGramophone);

		const card = (await screen.findByText("Now playing")).closest("[style]");
		expect(card?.getAttribute("style")).toContain(`--disc-change-duration: ${musicSettings.discChangeDuration}s`);
	});

	it("refuses a duration too short to show the new record before the card fades", () => {
		const tooShort = musicSettingsSchema.safeParse({ ...musicSettings, discChangeDuration: discChangeMinimum - 0.1 });

		expect(tooShort.success).toBe(false);
		expect(discChangeMinimum).toBeGreaterThanOrEqual(2.5);
	});

	it("goes away by itself", () => {
		vi.useFakeTimers();
		render(<DiscChange />);
		act(playFromGramophone);
		const shownAtFirst = screen.queryByText("Now playing") !== null;

		act(() => {
			vi.advanceTimersByTime(inMilliseconds(musicSettings.discChangeDuration));
		});

		expect(shownAtFirst).toBe(true);
		expect(screen.queryByText("Now playing")).not.toBeInTheDocument();
	});
});
