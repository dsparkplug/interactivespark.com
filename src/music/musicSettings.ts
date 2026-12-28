import { z } from "zod/mini";
import values from "./music.json";

const millisecondsPerSecond = 1000;

// The record swap in the disc card lands 1.05 × --duration-slow after the card appears, about 1.7 s, and the card
// starts fading 2 × --duration-fast before it goes, so it must stay long enough for the new record to be seen.
export const discChangeMinimum = 2.5;

// Every duration is in seconds, like the forest's settings. Timers and timestamps need milliseconds.
export function inMilliseconds(seconds: number): number {
	return seconds * millisecondsPerSecond;
}

export const musicSettingsSchema = z.strictObject({
	defaultVolume: z.number().check(z.minimum(0), z.maximum(1)),
	fadeIn: z.number().check(z.minimum(0), z.maximum(10)),
	fadeOut: z.number().check(z.minimum(0), z.maximum(10)),
	volumeRamp: z.number().check(z.minimum(0), z.maximum(2)),
	discChangeDuration: z.number().check(z.minimum(discChangeMinimum), z.maximum(10)),
	spotifyEmbedHeight: z.int().check(z.minimum(80), z.maximum(352)),
	bandcampEmbedHeight: z.int().check(z.minimum(42), z.maximum(120)),
	spotifyLoadTimeout: z.number().check(z.minimum(1), z.maximum(60)),
	spotifyStartTimeout: z.number().check(z.minimum(3), z.maximum(60)),
	keyboardSettle: z.number().check(z.minimum(0), z.maximum(1)),
	bandcampFocusPause: z.number().check(z.minimum(0), z.maximum(5)),
	bandcampTabWindow: z.number().check(z.minimum(0), z.maximum(2)),
	playerCollapseDelay: z.number().check(z.minimum(1), z.maximum(30)),
	touchTooltipLinger: z.number().check(z.minimum(0), z.maximum(10)),
});

export type MusicSettings = z.infer<typeof musicSettingsSchema>;

export const musicSettings: MusicSettings = musicSettingsSchema.parse(values);
