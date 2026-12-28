import type { ReactNode } from "react";
import { useTouchTooltip } from "@/hooks/useTouchTooltip";
import { musicEngine } from "./musicPlayer";
import { useMusicStore } from "./musicStore";
import { NoAiIcon } from "./NoAiIcon";
import styles from "./MusicControl.module.css";

interface FeckOffAiButtonProps {
	id: string;
}

const description = "Excludes AI-generated tunes from playlist and forest discoveries.";

function tooltip(on: boolean, touch: boolean): string {
	const action = touch ? "Tap to toggle." : "Click to toggle.";
	if (on)
		return `Feck Off AI mode is on and AI-generated tunes are excluded from playlist and forest discoveries. ${action}`;
	return `Feck Off AI mode is off and AI-generated tunes are included in playlist and forest discoveries. ${action}`;
}

export function FeckOffAiButton({ id }: FeckOffAiButtonProps): ReactNode {
	const feckOffAi = useMusicStore((state) => state.feckOffAi);
	const setFeckOffAi = useMusicStore((state) => state.setFeckOffAi);
	const touchTooltip = useTouchTooltip();

	function handleClick(): void {
		musicEngine.prepare();
		setFeckOffAi(!feckOffAi);
	}

	return (
		<>
			<button
				type="button"
				className={styles.feckOffAi}
				aria-label="Feck Off AI"
				aria-pressed={feckOffAi}
				aria-describedby={id}
				data-label={tooltip(feckOffAi, touchTooltip.touch)}
				data-touch-tooltip={touchTooltip.shown}
				{...touchTooltip.handlers}
				onClick={handleClick}
			>
				<NoAiIcon />
			</button>
			<span id={id} className="visually-hidden">{description}</span>
		</>
	);
}
