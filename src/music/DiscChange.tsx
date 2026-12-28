import { type ReactNode, useEffect } from "react";
import type { CustomProperties } from "@/types/CustomProperties";
import { trackById } from "./catalogue";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";
import styles from "./DiscChange.module.css";
import popup from "@/components/ui/OverlayPopup.module.css";

const timing: CustomProperties = { "--disc-change-duration": `${musicSettings.discChangeDuration}s` };

function Record(): ReactNode {
	return (
		<>
			<circle className={styles.vinyl} cx="42" cy="40" r="26" />
			<circle className={styles.groove} cx="42" cy="40" r="21" />
			<circle className={styles.groove} cx="42" cy="40" r="15" />
			<circle className={styles.label} cx="42" cy="40" r="8" />
			<circle className={styles.mark} cx="42" cy="35" r="1.4" />
		</>
	);
}

// A record player seen from above that swaps its record, shown when the visitor plays the tune a gramophone offers.
export function DiscChange(): ReactNode {
	const discChange = useMusicStore((state) => state.discChange);
	const clearDiscChange = useMusicStore((state) => state.clearDiscChange);
	const track = discChange === null ? undefined : trackById(discChange.trackId);

	useEffect(() => {
		if (discChange === null)
			return;

		const timer = setTimeout(clearDiscChange, inMilliseconds(musicSettings.discChangeDuration));
		return () => clearTimeout(timer);
	}, [discChange, clearDiscChange]);

	return (
		<div className={popup.region} aria-live="polite">
			{discChange && track && (
				<div key={discChange.id} className={styles.card} style={timing}>
					<svg className={styles.player} viewBox="0 0 100 80" aria-hidden="true" focusable="false">
						<rect className={styles.plinth} x="4" y="6" width="92" height="68" rx="6" />
						<circle className={styles.platter} cx="42" cy="40" r="28" />
						<g className={styles.outgoing}>
							<Record />
						</g>
						<g className={styles.incoming}>
							<g className={styles.spinning}>
								<Record />
							</g>
						</g>
						<circle className={styles.spindle} cx="42" cy="40" r="1.6" />
						<circle className={styles.pivot} cx="82" cy="16" r="4.5" />
						<path className={styles.arm} d="M82 16 L77 50 L66 56" />
					</svg>
					<p className={styles.text}>
						<span className={styles.caption}>Now playing</span>
						<span className={styles.title}>{track.title}</span>
					</p>
				</div>
			)}
		</div>
	);
}
