import type { ReactNode } from "react";
import snakeUrl from "@/assets/redBellyBlackSnake.webp";
import styles from "./RedBellyBlackSnake.module.css";

const imageWidth = 1040;
const imageHeight = 242;

export function RedBellyBlackSnake(): ReactNode {
	return (
		<div className={styles.snake} aria-hidden="true">
			<img className={styles.image} src={snakeUrl} width={imageWidth} height={imageHeight} alt="" />
			<svg className={styles.overlay} viewBox={`0 0 ${imageWidth} ${imageHeight}`} focusable="false">
				<path className={styles.tongue} d="M972 39 1004 41M1004 41 1017 34M1004 41 1017 48" />
			</svg>
		</div>
	);
}
