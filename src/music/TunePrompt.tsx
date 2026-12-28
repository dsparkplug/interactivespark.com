import type { ReactNode } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { trackById } from "./catalogue";
import { useMusicStore } from "./musicStore";
import styles from "./TunePrompt.module.css";
import popup from "@/components/ui/OverlayPopup.module.css";

// Shown while the spark stands in front of a gramophone that has just given up a new tune.
export function TunePrompt(): ReactNode {
	const offeredTrackId = useMusicStore((state) => state.offeredTrackId);
	const track = offeredTrackId === null ? undefined : trackById(offeredTrackId);
	const instruction = useMediaQuery("(pointer: coarse)") ? "Tap to play it" : "Click or press Enter to play it";

	return (
		<div className={popup.region} aria-live="polite">
			{track && (
				<p className={styles.prompt}>
					<span className={styles.found}>New tune found: <strong>{track.title}</strong></span>
					<span className={styles.instruction}>{instruction}</span>
				</p>
			)}
		</div>
	);
}
