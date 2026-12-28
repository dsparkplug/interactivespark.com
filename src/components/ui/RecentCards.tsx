import { type ReactNode, type RefObject, useId, useRef, useState } from "react";
import { discoveryLabel } from "@/content/discoveryLabels";
import { shelterStoriesPage } from "@/content/pageMeta";
import { shelterStory } from "@/content/shelterStories";
import { recentCardsLimit, useRecentCardsStore } from "@/experience/state/recentCardsStore";
import { useDismiss } from "@/hooks/useDismiss";
import { DiscoveryIcon } from "./DiscoveryIcon";
import styles from "./RecentCards.module.css";

const iconSize = 24;
const label = "Show recent cards";

interface RecentCardsProps {
	buttonRef: RefObject<HTMLButtonElement | null>;
	// The tally's own styles, so this button and panel match its more button and panel.
	buttonClassName: string;
	panelClassName: string;
	titleClassName: string;
}

// A button beside the tally that shows this visit's last few cards again, so one missed or read too quickly can be read.
export function RecentCards({ buttonRef, buttonClassName, panelClassName, titleClassName }: RecentCardsProps): ReactNode {
	const cards = useRecentCardsStore((state) => state.cards);
	const panelId = useId();
	const titleId = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	useDismiss(open, setOpen, rootRef, buttonRef);
	if (cards.length === 0)
		return null;

	return (
		<div ref={rootRef} className={styles.recent}>
			<button
				ref={buttonRef}
				type="button"
				className={buttonClassName}
				data-needed
				data-label={label}
				aria-label={label}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(!open)}
			>
				<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
					<g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
						<path d="M9 5.5V4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 20 4v12.5a1.5 1.5 0 0 1-1.5 1.5H16.5" />
						<rect x="4" y="5.5" width="12.5" height="16" rx="1.5" />
					</g>
				</svg>
			</button>
			<section
				id={panelId}
				className={panelClassName}
				aria-labelledby={titleId}
				hidden={!open}
				tabIndex={0}
				data-keeps-arrows=""
			>
				<h2 id={titleId} className={titleClassName}>Recent cards</h2>
				<p className={styles.intro}>
					The last {recentCardsLimit} cards from this visit, newest first. A discovery found again keeps only its latest card.
				</p>
				<ol className={styles.list}>
					{cards.map(({ type, note, serial }) => (
						<li key={serial} className={styles.entry}>
							<span className={styles.icon}><DiscoveryIcon type={type} size={iconSize} /></span>
							<div className={styles.text}>
								<p className={styles.name}>{discoveryLabel(type)}</p>
								{note && <p className={styles.note}>{note}</p>}
								{shelterStory(type) && (
									<a className={styles.more} href={`${shelterStoriesPage.path}#${type}`} target="_blank" rel="noopener">
										Read the full story <span className="visually-hidden">(opens in a new tab)</span>
									</a>
								)}
							</div>
						</li>
					))}
				</ol>
			</section>
		</div>
	);
}
