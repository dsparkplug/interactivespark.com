import { lazy, type ReactNode, Suspense, useMemo } from "react";
import { useLocation } from "react-router";
import { useLoadStopwatch } from "@/analytics/useLoadStopwatch";
import { LoadingSplash } from "@/components/ui/LoadingSplash";
import { homePage } from "@/content/pageMeta";
import { parseExperienceParams } from "@/experience/config/urlParams";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { usePageMeta } from "@/hooks/usePageMeta";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { HomeOverlay } from "./HomeOverlay";
import styles from "./HomePage.module.css";

const InteractiveForest = lazy(() => import("@/experience/InteractiveForest"));

export function HomePage(): ReactNode {
	usePageMeta(homePage);
	const location = useLocation();
	const params = useMemo(() => parseExperienceParams(location.search), [location.search]);
	const reducedMotion = useReducedMotion();
	const loadElapsed = useLoadStopwatch(location.search);
	const dismissHint = useExperienceUiStore((state) => state.dismissHint);
	const loaded = useExperienceUiStore((state) => state.loaded);
	const loadProgress = useExperienceUiStore((state) => state.loadProgress);

	return (
		<main className={styles.home} onPointerDown={loaded ? dismissHint : undefined} onKeyDown={loaded ? dismissHint : undefined}>
			<Suspense fallback={<div className={styles.loading} />}>
				<InteractiveForest key={location.search} params={params} reducedMotion={reducedMotion} loadElapsed={loadElapsed} />
			</Suspense>
			<HomeOverlay />
			<LoadingSplash visible={!loaded} progress={loadProgress} />
		</main>
	);
}
