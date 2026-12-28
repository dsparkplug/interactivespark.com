import type { ReactNode } from "react";
import styles from "./RideButton.module.css";

interface RideButtonProps {
	riding: boolean;
	onToggle: () => void;
}

// Easy movement's ride for a pointer or a switch, so travelling needs only single presses.
export function RideButton({ riding, onToggle }: RideButtonProps): ReactNode {
	return (
		<div className={styles.ride}>
			<button type="button" className={styles.button} onClick={onToggle}>
				{riding ? "Stop" : "Ride"}
			</button>
		</div>
	);
}
