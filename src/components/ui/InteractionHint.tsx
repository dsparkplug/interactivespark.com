import type { ReactNode } from "react";
import styles from "./InteractionHint.module.css";

interface InteractionHintProps {
	visible: boolean;
}

export function InteractionHint({ visible }: InteractionHintProps): ReactNode {
	return (
		<p className={styles.hint} data-visible={visible} aria-hidden={!visible}>
			move · pause · explore
		</p>
	);
}
