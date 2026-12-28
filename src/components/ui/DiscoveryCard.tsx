import { type FocusEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { discoveryLabel, discoveryName } from "@/content/discoveryLabels";
import { shelterStoriesPage } from "@/content/pageMeta";
import { shelterStory } from "@/content/shelterStories";
import { forestElementId } from "@/experience/forestElementId";
import { type DiscoveryCard as Card, useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { useEscape } from "@/hooks/useEscape";
import type { CustomProperties } from "@/types/CustomProperties";
import { DiscoveryIcon } from "./DiscoveryIcon";
import styles from "./DiscoveryCard.module.css";
import popup from "./OverlayPopup.module.css";

const iconSize = 48;
const millisecondsPerSecond = 1000;

// Names a discovery once it is revealed, and stays while the torch is on it and for a few seconds after.
export function DiscoveryCard(): ReactNode {
	const card = useExperienceUiStore((state) => state.discoveryCard);
	return card === null ? null : <CardView key={card.serial} card={card} />;
}

// A bus shelter scene's card tells the start of its story, with a link to the rest, so the visitor can reach into it.
// It stays while the pointer or focus is in it. A card the visitor asked to keep stays until closed, with Escape or its
// close button. Any other card only names the discovery and gives a note, which the live region already reads aloud, so
// it is hidden from assistive technology.
function CardView({ card }: { card: Card }): ReactNode {
	const clearDiscoveryCard = useExperienceUiStore((state) => state.clearDiscoveryCard);
	const sectionRef = useRef<HTMLElement>(null);
	const [lingering, setLingering] = useState(false);
	// Focus inside the card would be lost when it goes, so it returns to the forest, where the arrow keys steer.
	const close = (): void => {
		const hadFocus = sectionRef.current?.contains(document.activeElement) ?? false;
		clearDiscoveryCard();
		if (hadFocus)
			document.getElementById(forestElementId)?.focus();
	};
	const held = card.held || lingering || card.stays;

	useEffect(() => {
		if (held)
			return;

		const timer = setTimeout(clearDiscoveryCard, card.duration * millisecondsPerSecond);
		return () => clearTimeout(timer);
	}, [card, held, clearDiscoveryCard]);

	// A card can appear while a panel is open, so it lets Escape close the panel first whichever came first.
	useEscape(card.stays, close, true);

	const story = shelterStory(card.type);
	const timing: CustomProperties = { "--discovery-card-duration": `${card.duration}s` };
	const closable = story !== undefined || card.stays;
	const className = [styles.card, closable && styles.story, held && styles.held].filter(Boolean).join(" ");
	const text = (
		<p className={styles.text}>
			<span className={styles.found}>You have found <strong>{discoveryName(card.type)}</strong></span>
			<span className={styles.note}>{card.note}</span>
		</p>
	);
	const icon = (
		<span className={styles.icon}>
			<DiscoveryIcon type={card.type} size={iconSize} />
		</span>
	);

	if (!closable) {
		return (
			<div className={popup.region} aria-hidden="true">
				<div className={className} style={timing}>{icon}{text}</div>
			</div>
		);
	}

	const leave = (event: FocusEvent<HTMLElement>): void => {
		if (!event.currentTarget.contains(event.relatedTarget))
			setLingering(false);
	};
	return (
		<div className={popup.region}>
			<section
				ref={sectionRef}
				className={className}
				style={timing}
				aria-label={story?.title ?? discoveryLabel(card.type)}
				data-overlay=""
				onPointerEnter={() => setLingering(true)}
				onPointerLeave={() => setLingering(false)}
				onFocus={() => setLingering(true)}
				onBlur={leave}
			>
				{icon}
				<div className={styles.storyText}>
					{text}
					{story && (
						<a className={styles.more} href={`${shelterStoriesPage.path}#${card.type}`} target="_blank" rel="noopener">
							Read the full story <span className="visually-hidden">(opens in a new tab)</span>
						</a>
					)}
				</div>
				<button type="button" className={styles.close} aria-label="Close" onClick={close}>×</button>
			</section>
		</div>
	);
}
