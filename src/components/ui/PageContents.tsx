import { type MouseEvent, type ReactNode, useId, useMemo } from "react";
import { useActiveSection } from "@/hooks/useActiveSection";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import type { PageSection } from "@/types/PageSection";
import styles from "./PageContents.module.css";

interface PageContentsProps {
	sections: readonly PageSection[];
	className?: string;
}

export function PageContents({ sections, className }: PageContentsProps): ReactNode {
	const labelId = useId();
	const ids = useMemo(() => sections.map((section) => section.id), [sections]);
	const { active, pin } = useActiveSection(ids);
	const reducedMotion = useReducedMotion();

	// Scrolls here rather than letting the browser follow the fragment, so the movement can be smooth. Following the
	// fragment would also have moved the keyboard's place in the page, so focus moves to the section instead, which
	// needs the target to be focusable, as a heading with tabIndex -1 is.
	function handleClick(event: MouseEvent<HTMLAnchorElement>, id: string): void {
		const target = document.getElementById(id);
		if (!target)
			return;

		event.preventDefault();
		pin(id);
		target.focus({ preventScroll: true });
		target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
		window.history.replaceState(window.history.state, "", `#${id}`);
	}

	return (
		<nav className={className} aria-labelledby={labelId}>
			<p id={labelId} className={styles.label}>On this page</p>
			<ul className={styles.list}>
				{sections.map((section) => (
					<li key={section.id}>
						<a
							className={styles.link}
							href={`#${section.id}`}
							aria-current={section.id === active ? "location" : undefined}
							onClick={(event) => handleClick(event, section.id)}
						>
							{section.title}
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}
