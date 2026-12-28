import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { countLoads } from "../test/frameLoads";
import { handoverTrack } from "../test/tracks";
import { BandcampEmbed } from "./BandcampEmbed";
import { bandcampPlayerUrl } from "./bandcampPlayerUrl";

const track = handoverTrack();
const playerTitle = `Bandcamp player: ${track.title}`;

function embed(playing: boolean, active: boolean): ReactNode {
	return <BandcampEmbed title={track.title} copy={track.bandcamp} playing={playing} active={active} onPress={() => undefined} />;
}

describe("BandcampEmbed", () => {
	it("reloads the player to silence it when a press is undone while the music stays on", () => {
		const view = render(embed(true, true));
		const frame = screen.getByTitle(playerTitle);
		const loads = countLoads(frame);

		view.rerender(embed(true, false));

		expect(loads()).toBe(1);
		expect(frame).toHaveAttribute("src", bandcampPlayerUrl(track.bandcamp));
	});

	it("leaves a player that was never pressed or focused alone when the music is turned off", () => {
		const view = render(embed(true, false));
		const loads = countLoads(screen.getByTitle(playerTitle));

		view.rerender(embed(false, false));

		expect(loads()).toBe(0);
	});
});
