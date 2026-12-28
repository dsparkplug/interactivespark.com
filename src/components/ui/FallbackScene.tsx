import type { ReactNode } from "react";
import styles from "./FallbackScene.module.css";

export function FallbackScene(): ReactNode {
	return (
		<div className={styles.fallback}>
			<div className={styles.glow} aria-hidden="true" />
			<p className={styles.message}>
				This browser can't show the interactive forest. Try a recent version of Chrome, Edge, Firefox or Safari.
			</p>
		</div>
	);
}
