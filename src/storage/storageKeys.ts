// What the site saves in local storage. The end-to-end tests import this to seed and read saved state, so it imports
// nothing.
export const musicStorage = { key: "interactivespark-music", version: 2 } as const;
export const discoveryTallyStorage = { key: "interactivespark-discoveries", version: 1 } as const;
export const comfortStorage = { key: "interactivespark-comfort", version: 1 } as const;

export interface StoredMusic {
	selectedTrackId: string;
	volume: number;
	foundTrackIds: string[];
	unseenTrackIds: string[];
	spotifyPreview?: boolean;
	feckOffAi?: boolean;
}
// Holds the bare theme name, because public/theme.js reads it before the page's own scripts load.
export const colourThemeStorage = { key: "interactivespark-theme" } as const;

// The motion choice is one of MotionPreference's values, kept as a string so this file imports nothing.
export interface StoredComfort {
	motion: string;
	startlingScenes: boolean;
	cardsStay: boolean;
	easyMovement: boolean;
	stopForEyes: boolean;
}
