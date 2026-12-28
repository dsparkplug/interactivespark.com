import type { ReactNode } from "react";
import type { CustomProperties } from "@/types/CustomProperties";
import styles from "./LoadingSplash.module.css";

// Every visitor reads this while the forest loads, and it is the home page's only description in its prerendered HTML.
const introduction = "A night ride through an Australian eucalypt forest near Canberra. Move to travel, and pause to see "
	+ "what your light reveals: kangaroos, gliders, ghost fungus and stranger things.";

interface LoadingSplashProps {
	visible: boolean;
	progress: number;
}

export function LoadingSplash({ visible, progress }: LoadingSplashProps): ReactNode {
	const percent = Math.round(Math.min(1, Math.max(0, progress)) * 100);
	const bar: CustomProperties = { "--progress": percent / 100 };

	return (
		<div className={styles.splash} data-visible={visible} aria-hidden={!visible}>
			<div className={styles.spark} />
			<p className={styles.title}>
				Interactive <span className={styles.accent}>Spark</span>
			</p>
			<p className={styles.introduction}>{introduction}</p>
			<div
				className={styles.track}
				role="progressbar"
				aria-label="Loading the forest"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={percent}
			>
				<div className={styles.bar} style={bar} />
			</div>
			<p className={styles.caption}>lighting the forest…</p>
		</div>
	);
}
