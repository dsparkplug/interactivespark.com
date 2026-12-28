import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { hiddenTracks } from "./catalogue";
import { useMusicStore } from "./musicStore";
import { TunePrompt } from "./TunePrompt";

const [firstHidden] = hiddenTracks([]);

describe("TunePrompt", () => {
	beforeEach(() => {
		useMusicStore.getState().reset();
	});

	it("shows nothing while no tune is on offer", () => {
		render(<TunePrompt />);

		expect(screen.queryByText(/New tune found/)).not.toBeInTheDocument();
	});

	it("names the tune on offer and how to play it", async () => {
		render(<TunePrompt />);

		act(() => useMusicStore.getState().offer(firstHidden?.id ?? null));

		expect(await screen.findByText(firstHidden?.title ?? "")).toBeInTheDocument();
		expect(screen.getByText("Click or press Enter to play it")).toBeInTheDocument();
	});
});
