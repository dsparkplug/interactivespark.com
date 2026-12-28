import { type ChangeEvent, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useDismiss } from "@/hooks/useDismiss";
import { TrackSource } from "@/types/Music";
import { findableTracks, fullTrackSource, playableTracks, trackById } from "./catalogue";
import { FeckOffAiButton } from "./FeckOffAiButton";
import { musicEngine } from "./musicPlayer";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import { TrackSourceIcon } from "./TrackSourceIcon";
import styles from "./MusicControl.module.css";

interface TrackPanelProps {
	id: string;
	open: boolean;
}

function hiddenTunesText(count: number): string {
	if (count === 1)
		return "1 more tune still hidden in the forest";
	return `${count} more tunes still hidden in the forest`;
}

const arrowKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

interface PlayerNotesProps {
	id: string;
	bandcamp: boolean;
	panelOpen: boolean;
}

// The notes show on hover, and on a tap or key press for devices without one. They close with the panel, so they are
// never open inside a hidden panel, and opening them again puts them inside the panel for Escape.
function PlayerNotes({ id, bandcamp, panelOpen }: PlayerNotesProps): ReactNode {
	const rootRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	if (open && !panelOpen)
		setOpen(false);
	useDismiss(open, setOpen, rootRef, buttonRef);

	return (
		<div ref={rootRef} className={styles.info}>
			<button
				ref={buttonRef}
				type="button"
				className={styles.infoButton}
				aria-label="About the Spotify and Bandcamp players"
				aria-expanded={open}
				aria-controls={id}
				onClick={() => setOpen(!open)}
			>
				<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
					<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
					<path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M12 11v6M12 7.4v.1" />
				</svg>
			</button>
			<div id={id} className={styles.notes} hidden={!open}>
				<p>
					Availability of Spotify tracks may vary by browser or listener. Spotify tracks play through Spotify, which may
					set its own cookies.
				</p>
				{bandcamp && (
					<p>Tracks marked Bandcamp can also be heard in full through Bandcamp's player, which may set its own cookies.</p>
				)}
			</div>
		</div>
	);
}

export function TrackPanel({ id, open }: TrackPanelProps): ReactNode {
	const foundTrackIds = useMusicStore((state) => state.foundTrackIds);
	const selectedTrackId = useMusicStore((state) => state.selectedTrackId);
	const volume = useMusicStore((state) => state.volume);
	const spotifyPreview = useMusicStore((state) => state.spotifyPreview);
	const feckOffAi = useMusicStore((state) => state.feckOffAi);
	const select = useMusicStore((state) => state.select);
	const setVolume = useMusicStore((state) => state.setVolume);
	const [arrowedTrackId, setArrowedTrackId] = useState<string | null>(null);
	const arrowing = useRef(false);
	const settleTimer = useRef(0);
	const checkedTrackId = arrowedTrackId ?? selectedTrackId;
	const hiddenCount = findableTracks(foundTrackIds, feckOffAi).length;
	const tracks = playableTracks(foundTrackIds, feckOffAi).map((track) => ({ track, source: fullTrackSource(track, spotifyPreview) }));
	const fileSelected = trackById(selectedTrackId)?.source === TrackSource.File;
	const listsBandcamp = tracks.some((entry) => entry.source === TrackSource.Bandcamp);

	useEffect(() => () => window.clearTimeout(settleTimer.current), []);

	function noteArrow(event: KeyboardEvent<HTMLInputElement>): void {
		arrowing.current = arrowKeys.has(event.key);
	}

	function endArrow(): void {
		arrowing.current = false;
	}

	// Browsers let audio start only from a press, and the music may already be on through Spotify or Bandcamp. An arrow
	// key moves the choice to the next track, so a track chosen that way starts only once the visitor stops on it.
	function handleSelect(trackId: string): void {
		musicEngine.prepare();
		window.clearTimeout(settleTimer.current);
		if (!arrowing.current) {
			setArrowedTrackId(null);
			select(trackId);
			return;
		}

		arrowing.current = false;
		setArrowedTrackId(trackId);
		settleTimer.current = window.setTimeout(() => {
			setArrowedTrackId(null);
			select(trackId);
		}, inMilliseconds(musicSettings.keyboardSettle));
	}

	function handleVolume(event: ChangeEvent<HTMLInputElement>): void {
		setVolume(Number(event.target.value));
	}

	return (
		<section id={id} className={styles.panel} hidden={!open} aria-labelledby={`${id}-title`}>
			<div className={styles.header}>
				<h2 id={`${id}-title`} className={styles.title}>Music discovered in the forest</h2>
				<FeckOffAiButton id={`${id}-feck-off-ai`} />
			</div>
			<div className={styles.trackScroll}>
				<fieldset className={styles.tracks}>
					<legend className="visually-hidden">Track</legend>
					{tracks.map(({ track, source }) => (
						<label key={track.id} className={styles.track}>
							<input
								type="radio"
								name={`${id}-track`}
								value={track.id}
								checked={track.id === checkedTrackId}
								onKeyDown={noteArrow}
								onKeyUp={endArrow}
								onChange={() => handleSelect(track.id)}
							/>
							<span className={styles.trackTitle}>{track.title}</span>
							<span className={styles.trackArtist}>{track.artist}</span>
							<TrackSourceIcon source={source} />
						</label>
					))}
				</fieldset>
			</div>
			<div className={styles.footer}>
				{hiddenCount > 0 && <p className={styles.hidden}>{hiddenTunesText(hiddenCount)}</p>}
				<PlayerNotes id={`${id}-notes`} bandcamp={listsBandcamp} panelOpen={open} />
			</div>
			{fileSelected && (
				<label className={styles.volume}>
					<span>Volume</span>
					<input
						type="range"
						min="0"
						max="1"
						step="0.01"
						value={volume}
						aria-valuetext={`${Math.round(volume * 100)}%`}
						onChange={handleVolume}
					/>
				</label>
			)}
		</section>
	);
}
