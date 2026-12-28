import type { BandcampCopy } from "../types/Music";

// The player's colours are URL parameters, so they repeat the night and amber tokens.
const playerStyle = "size=small/bgcol=0a0e17/linkcol=ffd38a/transparent=true/";

export function bandcampPlayerUrl(copy: BandcampCopy): string {
	const album = copy.albumId === undefined ? "" : `album=${copy.albumId}/`;
	return `https://bandcamp.com/EmbeddedPlayer/${album}track=${copy.trackId}/${playerStyle}`;
}
