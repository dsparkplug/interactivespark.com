import { type ReactNode, useEffect } from "react";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { useExperience } from "./ExperienceContext";
import { useSafeFrame } from "./useSafeFrame";

interface AdaptiveQualityProps {
	enabled: boolean;
}

// Measuring starts once the loading screen lifts, because the frames behind it are slowed by downloads and shader
// compiles.
export function AdaptiveQuality({ enabled }: AdaptiveQualityProps): ReactNode {
	const loaded = useExperienceUiStore((state) => state.loaded);

	return enabled && loaded ? <QualityMonitor /> : null;
}

function QualityMonitor(): ReactNode {
	const { config, qualityGovernor: governor } = useExperience();

	// A restart builds a new forest, whose first frames are slowed by shader compiles.
	useEffect(() => governor.startAgain(), [governor]);

	useSafeFrame((_, delta) => {
		const settings = config.current.quality;
		const level = governor.update(delta, config.qualityLevel, settings);
		if (level !== config.qualityLevel)
			config.setQuality(level);
	});

	return null;
}
