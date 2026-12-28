import type { ReactNode } from "react";
import styles from "./Wordmark.module.css";

export function Wordmark(): ReactNode {
	return (
		<h1 className={styles.wordmark}>
			Interactive <span className={styles.spark}>Spark</span>
		</h1>
	);
}
