import { type ReactNode, useEffect, useRef } from "react";
import type { BandcampCopy } from "@/types/Music";
import { bandcampPlayerUrl } from "./bandcampPlayerUrl";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { makeWayForBandcamp } from "./spotifyPlayback";
import styles from "./MusicControl.module.css";

interface BandcampEmbedProps {
	title: string;
	copy: BandcampCopy;
	playing: boolean;
	active: boolean;
	collapsed?: boolean;
	onPress: () => void;
}

// Bandcamp's player has no API, so a press inside it is seen only as focus moving into its frame. No event marks a
// move from another frame, such as Spotify's, so focus is checked on a short interval while the page lacks it.
const pressCheckMs = 250;

export function BandcampEmbed({ title, copy, playing, active, collapsed = false, onPress }: BandcampEmbedProps): ReactNode {
	const frameRef = useRef<HTMLIFrameElement>(null);
	const url = bandcampPlayerUrl(copy);
	const shown = useRef({ playing, active, url });
	// Whether keyboard focus has reached the player since it last loaded, so it may be playing unseen.
	const keyboardFocused = useRef(false);

	// The player can stay on screen after the music is turned off, so it is reloaded to silence it. A new track has
	// already loaded through the new address, and assigning the address again would load it twice.
	useEffect(() => {
		const last = shown.current;
		const turnedOff = last.playing && !playing;
		const reload = last.url === url && ((last.active && !active) || (keyboardFocused.current && turnedOff));
		if (reload && frameRef.current)
			frameRef.current.src = url;
		if (reload || last.url !== url)
			keyboardFocused.current = false;
		shown.current = { playing, active, url };
	}, [url, playing, active]);

	useEffect(() => {
		if (active)
			return;

		let timer = 0;
		let lastTab = Number.NEGATIVE_INFINITY;
		let blurredAt = 0;
		let byKeyboard = false;
		const stop = (): void => window.clearInterval(timer);
		const noteTab = (event: KeyboardEvent): void => {
			if (event.key === "Tab")
				lastTab = performance.now();
		};
		const check = (): void => {
			const focused = document.activeElement === frameRef.current;
			if (!byKeyboard) {
				if (focused) {
					stop();
					onPress();
				}
				return;
			}
			if (!focused) {
				byKeyboard = false;
				return;
			}

			keyboardFocused.current = true;
			if (performance.now() - blurredAt < inMilliseconds(musicSettings.bandcampFocusPause))
				return;

			stop();
			makeWayForBandcamp();
		};
		// Tabbing into the player moves focus to it just as a press does, so focus that follows a Tab is not a press.
		// Spotify pauses only once that focus has stayed, so tabbing past the player changes nothing. Whether focus came
		// from a key is decided when the page loses focus, and dropped if a check finds focus anywhere else first, such as
		// in Spotify's frame. A move from there into this player before that check would still count as keyboard focus.
		const watch = (): void => {
			stop();
			blurredAt = performance.now();
			byKeyboard = blurredAt - lastTab < inMilliseconds(musicSettings.bandcampTabWindow);
			timer = window.setInterval(check, pressCheckMs);
		};
		window.addEventListener("keydown", noteTab, true);
		window.addEventListener("blur", watch);
		window.addEventListener("focus", stop);
		if (!document.hasFocus())
			watch();
		return () => {
			window.removeEventListener("keydown", noteTab, true);
			window.removeEventListener("blur", watch);
			window.removeEventListener("focus", stop);
			stop();
		};
	}, [active, onPress]);

	return (
		<div className={`${styles.embed} ${styles.bandcamp}`} hidden={collapsed} data-player-option>
			<div>
				<iframe
					ref={frameRef}
					src={url}
					title={`Bandcamp player: ${title}`}
					width="100%"
					height={musicSettings.bandcampEmbedHeight}
				/>
			</div>
			{!active && <p className={styles.hint}>Press play to hear the full track from Bandcamp.</p>}
		</div>
	);
}
