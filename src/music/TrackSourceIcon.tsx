import type { ReactNode } from "react";
import { TrackSource } from "@/types/Music";
import styles from "./MusicControl.module.css";

interface TrackSourceIconProps {
	source: TrackSource;
}

const sourceLabels: Record<TrackSource, string> = {
	[TrackSource.File]: "MP3",
	[TrackSource.Spotify]: "Spotify",
	[TrackSource.Bandcamp]: "Bandcamp",
};

function SpotifyMark(): ReactNode {
	return (
		<>
			<circle cx="12" cy="12" r="10" fill="currentColor" />
			<path fill="none" stroke="var(--colour-night-900)" strokeWidth="1.7" strokeLinecap="round" d="M6.6 9.3c3.6-1.1 7.5-.8 10.8 1M7.3 12.4c3-.8 6-.5 8.6.9M7.9 15.3c2.3-.6 4.5-.3 6.4.7" />
		</>
	);
}

function FileMark(): ReactNode {
	return (
		<>
			<path fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" d="M6 2.8h8l4 4v14.4H6z M14 2.8v4h4" />
			<path fill="currentColor" d="M11.6 16.3a1.7 1.7 0 1 1-1-1.55V10l3.6-.9v1.6l-2.6.65z" />
		</>
	);
}

function BandcampMark(): ReactNode {
	return <path fill="currentColor" d="M1.5 18.5 8 5.5h14.5L16 18.5z" />;
}

const sourceMarks: Record<TrackSource, () => ReactNode> = {
	[TrackSource.File]: FileMark,
	[TrackSource.Spotify]: SpotifyMark,
	[TrackSource.Bandcamp]: BandcampMark,
};

export function TrackSourceIcon({ source }: TrackSourceIconProps): ReactNode {
	const Mark = sourceMarks[source];
	return (
		<span className={styles.source}>
			<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
				<Mark />
			</svg>
			<span className="visually-hidden">{sourceLabels[source]}</span>
		</span>
	);
}
