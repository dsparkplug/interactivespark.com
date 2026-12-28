import type { ReactNode } from "react";

interface LiveAnnouncerProps {
	message: string;
	serial: number;
}

// The region stays mounted, because a live region added along with its text is often not read. Its content is keyed
// on the serial, so a repeated message replaces the text rather than leaving it unchanged.
export function LiveAnnouncer({ message, serial }: LiveAnnouncerProps): ReactNode {
	return (
		<p className="visually-hidden" role="status" aria-live="polite">
			<span key={serial}>{message}</span>
		</p>
	);
}
