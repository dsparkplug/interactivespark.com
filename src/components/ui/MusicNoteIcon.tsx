import type { ReactNode } from "react";

interface MusicNoteIconProps {
	crossedOut: boolean;
}

export const musicNotePath = "M9 17.5a3 3 0 1 1-2-2.83V5.2a1 1 0 0 1 .76-.97l10-2.5A1 1 0 0 1 19 2.7v12.8a3 3 0 1 1-2-2.83V6.03l-8 2V17.5Z";

export function MusicNoteIcon({ crossedOut }: MusicNoteIconProps): ReactNode {
	return (
		<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
			<path fill="currentColor" d={musicNotePath} />
			{crossedOut && <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M3 3l18 18" />}
		</svg>
	);
}
