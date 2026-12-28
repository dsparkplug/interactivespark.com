export enum SpotifyEvent {
	Ready = "ready",
	PlaybackUpdate = "playback_update",
}

export interface SpotifyPlaybackUpdate {
	data: { isPaused: boolean; isBuffering: boolean; duration: number; position: number };
}

export interface SpotifyController {
	play(): void;
	pause(): void;
	resume(): void;
	seek(seconds: number): void;
	destroy(): void;
	addListener(event: SpotifyEvent.Ready, listener: () => void): void;
	addListener(event: SpotifyEvent.PlaybackUpdate, listener: (update: SpotifyPlaybackUpdate) => void): void;
}

interface SpotifyControllerOptions {
	uri: string;
	width?: number | string;
	height?: number | string;
}

export interface SpotifyIframeApi {
	createController(element: HTMLElement, options: SpotifyControllerOptions, callback: (controller: SpotifyController) => void): void;
}

declare global {
	interface Window {
		onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
		SpotifyIframeConfig?: { loading?: number };
	}
}
