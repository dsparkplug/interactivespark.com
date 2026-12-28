import { catalogue } from "../music/catalogue";
import { type BandcampCopy, type MusicTrack, type SpotifyTrack, TrackSource } from "../types/Music";
import { firstTrackWithCopy } from "./bandcampCopies";

type HandoverTrack = SpotifyTrack & { bandcamp: BandcampCopy };

function isSpotify(track: MusicTrack): track is SpotifyTrack {
	return track.source === TrackSource.Spotify;
}

function isHandover(track: MusicTrack): track is HandoverTrack {
	return isSpotify(track) && track.bandcamp !== undefined;
}

// The catalogue's entry for the first playlist track with a Bandcamp copy.
export function handoverTrack(): HandoverTrack {
	const { spotifyId } = firstTrackWithCopy();
	const track = catalogue.filter(isHandover).find((entry) => entry.spotifyId === spotifyId);
	if (!track)
		throw new Error("The catalogue leaves out a playlist track that has a Bandcamp copy.");
	return track;
}

// The first playlist track without a Bandcamp copy.
export function spotifyOnlyTrack(): SpotifyTrack {
	const track = catalogue.find((entry): entry is SpotifyTrack => isSpotify(entry) && !entry.bandcamp);
	if (!track)
		throw new Error("Every track in the playlist has a Bandcamp copy.");
	return track;
}
