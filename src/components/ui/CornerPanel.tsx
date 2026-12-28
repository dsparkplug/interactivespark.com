import { type ReactNode, useId, useRef, useState } from "react";
import { useDismiss } from "@/hooks/useDismiss";
import styles from "./CornerPanel.module.css";

interface CornerPanelProps {
	label: string;
	children: ReactNode;
}

// A button in the forest's corner that opens a panel above it, which a press outside or Escape closes. The panel follows
// its button, so Tab moves into it, and it can take focus, so a long one can be scrolled from the keyboard.
export function CornerPanel({ label, children }: CornerPanelProps): ReactNode {
	const panelId = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	const [open, setOpen] = useState(false);
	useDismiss(open, setOpen, rootRef, buttonRef);

	return (
		<div ref={rootRef} className={styles.corner} data-overlay="">
			<button
				ref={buttonRef}
				type="button"
				className={styles.toggle}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(!open)}
			>
				{label}
			</button>
			<section id={panelId} className={styles.panel} aria-label={label} hidden={!open} tabIndex={0} data-keeps-arrows="">
				{children}
			</section>
		</div>
	);
}
