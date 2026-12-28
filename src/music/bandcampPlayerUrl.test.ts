import { describe, expect, it } from "vitest";
import { bandcampPlayerUrl } from "./bandcampPlayerUrl";

const style = "size=small/bgcol=0a0e17/linkcol=ffd38a/transparent=true/";

describe("bandcampPlayerUrl", () => {
	it("plays a track from its album, in the site's colours", () => {
		const url = bandcampPlayerUrl({ albumId: 12, trackId: 34, url: "https://artist.bandcamp.com/track/a" });

		expect(url).toBe(`https://bandcamp.com/EmbeddedPlayer/album=12/track=34/${style}`);
	});

	it("plays a single, which has no album, by its track alone", () => {
		const url = bandcampPlayerUrl({ trackId: 34, url: "https://artist.bandcamp.com/track/a" });

		expect(url).toBe(`https://bandcamp.com/EmbeddedPlayer/track=34/${style}`);
	});
});
