import { type ReactNode, useId } from "react";

// The slash lies about 23 degrees from level, so it passes below the A's peak and above its crossbar, and between the
// I's serifs, and the mask cuts a gap in the letters on each side of it.
export function NoAiIcon(): ReactNode {
	const maskId = useId();
	return (
		<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
			<mask id={maskId}>
				<rect width="24" height="24" fill="white" />
				<path stroke="black" strokeWidth="2.6" d="M0 6.96 24 17.04" />
			</mask>
			<g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
				<circle cx="12" cy="12" r="11" strokeWidth="1.4" />
				<path mask={`url(#${maskId})`} strokeWidth="2" d="M6.2 17 9.1 7l2.9 10M7.1 14h4M15.6 7v10M14 7h3.2M14 17h3.2" />
				<path strokeWidth="1.3" d="M2.52 7.98 21.48 16.02" />
			</g>
		</svg>
	);
}
