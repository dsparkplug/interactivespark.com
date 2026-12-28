import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { discoveryLabel } from "@/content/discoveryLabels";
import { type DiscoveryCounts, useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { useRecentCardsStore } from "@/experience/state/recentCardsStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { useDismiss } from "@/hooks/useDismiss";
import { DiscoveryIcon } from "./DiscoveryIcon";
import { RecentCards } from "./RecentCards";
import styles from "./DiscoveryTally.module.css";

interface DiscoveryTallyProps {
	visible: boolean;
}

const types = Object.values(DiscoveryType);
const panelId = "discovery-panel";
const countFormat = new Intl.NumberFormat("en-AU");
const panelIconSize = 32;
const moreLabel = "Show all discoveries";

// Largest count first, so the top count is always on show. The sort is stable, so ties keep the enum's order.
function foundByCount(counts: DiscoveryCounts): DiscoveryType[] {
	return types.filter((type) => (counts[type] ?? 0) > 0).sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
}

function gapOf(element: Element): number {
	return parseFloat(getComputedStyle(element).columnGap) || 0;
}

function rowWidth(widths: number[], gap: number): number {
	return widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, widths.length - 1);
}

// How many items fit in one row, beside the recent cards button when there is one, leaving room for the more button
// when some do not fit. Always at least one, and every item before anything has been laid out, as in a test environment.
function fittingCount(root: HTMLElement, list: HTMLElement, more: HTMLElement, recent: HTMLElement | null): number {
	const width = root.clientWidth;
	const available = recent ? width - gapOf(root) - recent.offsetWidth : width;
	const widths = Array.from(list.querySelectorAll<HTMLElement>(":scope > li"), (item) => item.offsetWidth);
	const gap = gapOf(list);
	if (width === 0 || rowWidth(widths, gap) <= available)
		return widths.length;

	const room = available - gapOf(root) - more.offsetWidth;
	let count = 1;
	while (count < widths.length && rowWidth(widths.slice(0, count + 1), gap) <= room)
		count++;
	return count;
}

export function DiscoveryTally({ visible }: DiscoveryTallyProps): ReactNode {
	const counts = useDiscoveryTallyStore((state) => state.counts);
	const hasRecent = useRecentCardsStore((state) => state.cards.length > 0);
	const latest = useDiscoveryTallyStore((state) => state.latest);
	const rootRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLUListElement>(null);
	const moreRef = useRef<HTMLButtonElement>(null);
	const recentRef = useRef<HTMLButtonElement>(null);
	const [fitting, setFitting] = useState(types.length);
	const [opened, setOpen] = useState(false);
	const open = opened && visible;
	useDismiss(open, setOpen, rootRef, moreRef);
	const found = foundByCount(counts);

	useLayoutEffect(() => {
		const root = rootRef.current;
		const list = listRef.current;
		const more = moreRef.current;
		if (!root || !list || !more)
			return;

		const measure = (): void => setFitting(fittingCount(root, list, more, recentRef.current));
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(root);
		return () => observer.disconnect();
	}, [counts, hasRecent]);

	if (found.length === 0)
		return null;

	const overflowing = fitting < found.length;
	return (
		<div
			ref={rootRef}
			className={styles.tally}
			data-overlay=""
			data-visible={visible}
			aria-hidden={!visible}
			inert={!visible}
		>
			<ul ref={listRef} className={styles.row} aria-label="Discoveries found">
				{found.map((type, index) => {
					// A new key on each reveal remounts the item, which restarts its highlight.
					const serial = latest?.type === type ? latest.serial : 0;
					return (
						<li
							key={`${type}-${serial}`}
							className={styles.item}
							data-latest={serial > 0}
							data-overflow={index >= fitting}
							data-label={discoveryLabel(type)}
						>
							<DiscoveryIcon type={type} />
							<span className="visually-hidden">{discoveryLabel(type)}: </span>
							{countFormat.format(counts[type] ?? 0)}
						</li>
					);
				})}
			</ul>
			<RecentCards
				buttonRef={recentRef}
				buttonClassName={styles.more ?? ""}
				panelClassName={styles.panel ?? ""}
				titleClassName={styles.title ?? ""}
			/>
			<button
				ref={moreRef}
				type="button"
				className={styles.more}
				data-needed={overflowing}
				data-label={moreLabel}
				aria-label={moreLabel}
				aria-expanded={open}
				aria-controls={panelId}
				onClick={() => setOpen(!open)}
			>
				<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
					<path fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" d="M12 5v14M5 12h14" />
				</svg>
			</button>
			<section
				id={panelId}
				className={styles.panel}
				aria-labelledby={`${panelId}-title`}
				hidden={!open}
				tabIndex={0}
				data-keeps-arrows=""
			>
				<h2 id={`${panelId}-title`} className={styles.title}>All discoveries</h2>
				<ul className={styles.grid}>
					{found.map((type) => (
						<li key={type} className={styles.card}>
							<DiscoveryIcon type={type} size={panelIconSize} />
							<span className={styles.cardLabel}>{discoveryLabel(type)}</span>
							<span className={styles.cardCount}>{countFormat.format(counts[type] ?? 0)}</span>
						</li>
					))}
				</ul>
			</section>
		</div>
	);
}
