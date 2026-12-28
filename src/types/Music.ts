export enum TrackSource {
	File = "file",
	Spotify = "spotify",
	Bandcamp = "bandcamp",
}

interface TrackBase {
	id: string;
	title: string;
	artist: string;
	credit: string;
	aiGenerated: boolean;
	locked: boolean;
}

interface FileTrack extends TrackBase {
	source: TrackSource.File;
	src: string;
}

export interface BandcampCopy {
	albumId?: number;
	trackId: number;
	url: string;
}

export interface SpotifyTrack extends TrackBase {
	source: TrackSource.Spotify;
	spotifyId: string;
	bandcamp?: BandcampCopy;
}

export type MusicTrack = FileTrack | SpotifyTrack;
