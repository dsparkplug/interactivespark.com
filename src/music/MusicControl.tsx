import { type ReactNode, useRef, useState } from "react";
import { MusicNoteIcon } from "@/components/ui/MusicNoteIcon";
import { useDismiss } from "@/hooks/useDismiss";
import { useTouchTooltip } from "@/hooks/useTouchTooltip";
import { TrackSource } from "@/types/Music";
import { BandcampEmbed } from "./BandcampEmbed";
import { bandcampOffer, trackById } from "./catalogue";
import { musicEngine } from "./musicPlayer";
import { useMusicStore } from "./musicStore";
import { SpotifyEmbed } from "./SpotifyEmbed";
import { TrackPanel } from "./TrackPanel";
import { useMusicEngine } from "./useMusicEngine";
import { usePlayerCollapse } from "./usePlayerCollapse";
import styles from "./MusicControl.module.css";

const panelId = "music-panel";
const unseenId = "music-unseen";

function unseenText(count: number): string {
	if (count === 1)
		return "1 new tune in the track list";
	return `${count} new tunes in the track list`;
}

function toggleLabel(playing: boolean, unseenCount: number): string {
	const action = playing ? "Pause music" : "Play music";
	if (unseenCount === 0)
		return action;
	return `${action}\n${unseenText(unseenCount)}`;
}

interface MusicControlProps {
	leadingButton?: ReactNode;
}

// The leading button lets a page add a control of its own to the row, so it lines up with the music buttons.
export function MusicControl({ leadingButton }: MusicControlProps): ReactNode {
	const rootRef = useRef<HTMLElement>(null);
	const listButtonRef = useRef<HTMLButtonElement>(null);
	const audioRef = useRef<HTMLAudioElement>(null);
	useMusicEngine(audioRef);
	const listTooltip = useTouchTooltip();
	const toggleTooltip = useTouchTooltip();
	const playerOptionsTooltip = useTouchTooltip();
	const playing = useMusicStore((state) => state.playing);
	const panelOpen = useMusicStore((state) => state.panelOpen);
	const unseenCount = useMusicStore((state) => state.unseenTrackIds.length);
	const selected = useMusicStore((state) => trackById(state.selectedTrackId));
	const bandcampActive = useMusicStore((state) => state.bandcampActive);
	const bandcampCopy = useMusicStore((state) => bandcampOffer(selected, state.spotifyPreview, state.bandcampActive));
	const togglePlaying = useMusicStore((state) => state.togglePlaying);
	const setPanelOpen = useMusicStore((state) => state.setPanelOpen);
	const activateBandcamp = useMusicStore((state) => state.activateBandcamp);
	const spotifyTrack = selected?.source === TrackSource.Spotify ? selected : undefined;
	const bothPlayersShown = playing && !bandcampActive && bandcampCopy !== undefined;
	const playerCollapse = usePlayerCollapse(bothPlayersShown ? spotifyTrack?.id ?? null : null);
	// Spotify's player loads only once the visitor turns to the music, then stays so a pause and resume carries on.
	const [musicEngaged, setMusicEngaged] = useState(false);
	if ((panelOpen || playing) && !musicEngaged)
		setMusicEngaged(true);

	useDismiss(panelOpen, setPanelOpen, rootRef, listButtonRef);

	function handleToggle(): void {
		musicEngine.prepare();
		togglePlaying();
	}

	return (
		<aside ref={rootRef} className={styles.control} aria-label="Music">
			<div className={styles.buttons}>
				{leadingButton}
				{playerCollapse.available && (
					<button
						type="button"
						className={styles.playerOptionsButton}
						aria-label="Bandcamp player"
						aria-expanded={!playerCollapse.collapsed}
						data-label={playerCollapse.collapsed ? "Show Bandcamp player" : "Hide Bandcamp player"}
						data-touch-tooltip={playerOptionsTooltip.shown}
						{...playerOptionsTooltip.handlers}
						onClick={playerCollapse.toggle}
					>
						<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
							<path
								fill="none"
								stroke="currentColor"
								strokeWidth="2.5"
								strokeLinecap="round"
								d={playerCollapse.collapsed ? "M12 5v14M5 12h14" : "M5 12h14"}
							/>
						</svg>
					</button>
				)}
				<button
					ref={listButtonRef}
					type="button"
					className={styles.listButton}
					aria-label="Track list"
					data-label={panelOpen ? "Hide track list" : "Show track list"}
					data-touch-tooltip={listTooltip.shown}
					aria-expanded={panelOpen}
					aria-controls={panelId}
					{...listTooltip.handlers}
					onClick={() => setPanelOpen(!panelOpen)}
				>
					<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
						<path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
					</svg>
				</button>
				<button
					type="button"
					className={styles.toggle}
					aria-pressed={playing}
					aria-label="Play music"
					aria-describedby={unseenCount > 0 ? unseenId : undefined}
					data-unseen={unseenCount > 0}
					data-label={toggleLabel(playing, unseenCount)}
					data-touch-tooltip={toggleTooltip.shown}
					{...toggleTooltip.handlers}
					onClick={handleToggle}
				>
					<MusicNoteIcon crossedOut={!playing} />
				</button>
				{unseenCount > 0 && <span id={unseenId} className="visually-hidden">{unseenText(unseenCount)}</span>}
			</div>
			<TrackPanel id={panelId} open={panelOpen} />
			{spotifyTrack && !bandcampActive && musicEngaged && (
				<SpotifyEmbed
					spotifyId={spotifyTrack.spotifyId}
					visible={panelOpen || playing}
					hasFallback={bandcampCopy !== undefined}
					previewNoteCollapsed={playerCollapse.collapsed}
				/>
			)}
			{spotifyTrack && bandcampCopy && (panelOpen || playing) && (
				<BandcampEmbed
					title={spotifyTrack.title}
					copy={bandcampCopy}
					playing={playing}
					active={bandcampActive}
					collapsed={playerCollapse.collapsed}
					onPress={activateBandcamp}
				/>
			)}
			<audio ref={audioRef} preload="none" />
		</aside>
	);
}
