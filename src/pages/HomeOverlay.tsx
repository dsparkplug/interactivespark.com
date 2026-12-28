import type { ReactNode } from "react";
import { Link } from "react-router";
import { ComfortSettings } from "@/components/ui/ComfortSettings";
import { ControlsGuide } from "@/components/ui/ControlsGuide";
import { CornerPanel } from "@/components/ui/CornerPanel";
import { DiscoveryCard } from "@/components/ui/DiscoveryCard";
import { DiscoveryTally } from "@/components/ui/DiscoveryTally";
import { InteractionHint } from "@/components/ui/InteractionHint";
import { LiveAnnouncer } from "@/components/ui/LiveAnnouncer";
import { RideButton } from "@/components/ui/RideButton";
import { Wordmark } from "@/components/ui/Wordmark";
import { aboutPage, contactPage } from "@/content/pageMeta";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { useKeysReachForest } from "@/hooks/useKeysReachForest";
import { DiscChange } from "@/music/DiscChange";
import { TunePrompt } from "@/music/TunePrompt";
import styles from "./HomeOverlay.module.css";

export function HomeOverlay(): ReactNode {
	const hintVisible = useExperienceUiStore((state) => state.hintVisible);
	const announcement = useExperienceUiStore((state) => state.announcement);
	const loaded = useExperienceUiStore((state) => state.loaded);
	const rideAvailable = useExperienceUiStore((state) => state.rideAvailable);
	const riding = useExperienceUiStore((state) => state.riding);
	const requestRide = useExperienceUiStore((state) => state.requestRide);
	useKeysReachForest();

	return (
		<div className={styles.overlay}>
			<header className={styles.top}>
				<Wordmark />
			</header>
			<footer className={styles.bottom}>
				<div className={styles.corner}>
					<ControlsGuide />
					<CornerPanel label="Comfort">
						<ComfortSettings />
					</CornerPanel>
				</div>
				<TunePrompt />
				<DiscChange />
				<DiscoveryCard />
				{rideAvailable && <RideButton riding={riding} onToggle={() => requestRide(!riding)} />}
				<div className={styles.centre}>
					<InteractionHint visible={hintVisible} />
					<DiscoveryTally visible={loaded && !hintVisible} />
				</div>
				<nav className={styles.links} aria-label="Site">
					{[aboutPage, contactPage].map((page) => (
						<Link key={page.path} className={styles.link} to={page.path}>{page.name}</Link>
					))}
				</nav>
			</footer>
			<LiveAnnouncer message={announcement.text} serial={announcement.serial} />
		</div>
	);
}
