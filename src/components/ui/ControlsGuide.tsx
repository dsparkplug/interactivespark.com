import { type ReactNode, useState } from "react";
import { controls, controlsIntro, controlsNote, inputMethodLabels, inputMethods, startlingNote } from "@/content/controls";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { InputMethod } from "@/types/InputMethod";
import { CornerPanel } from "./CornerPanel";
import styles from "./ControlsGuide.module.css";

export function ControlsGuide(): ReactNode {
	const coarsePointer = useMediaQuery("(pointer: coarse)");
	const [chosenMethod, setMethod] = useState<InputMethod>();
	const method = chosenMethod ?? (coarsePointer ? InputMethod.Touch : InputMethod.Mouse);

	return (
		<CornerPanel label="Controls">
			<p className={styles.intro}>{controlsIntro}</p>
			<div className={styles.methods}>
				{inputMethods.map((item) => (
					<button
						key={item}
						type="button"
						className={styles.method}
						aria-pressed={item === method}
						onClick={() => setMethod(item)}
					>
						{inputMethodLabels[item]}
					</button>
				))}
			</div>
			<dl className={styles.list}>
				{controls[method].map((control) => (
					<div key={control.action} className={styles.row}>
						<dt>{control.action}</dt>
						<dd>{control.how}</dd>
					</div>
				))}
			</dl>
			<p className={styles.note}>{controlsNote}</p>
			<p className={styles.note}>{startlingNote}</p>
		</CornerPanel>
	);
}
