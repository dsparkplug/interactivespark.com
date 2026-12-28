import { type ReactNode, useEffect, useState } from "react";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { ModelName } from "../types/Assets";
import { AmbientLifeVisual } from "./AmbientLifeVisual";

export function AmbientLifeLayer(): ReactNode {
	const { simulation, config, assets, loadingWork } = useExperience();
	const [visual] = useState(() => new AmbientLifeVisual(simulation.ambient.eyes.length));

	useEffect(() => () => visual.dispose(), [visual]);
	useEffect(() => loadingWork.add(() => visual.warmPending), [loadingWork, visual]);

	useSafeFrame(() => {
		const bat = assets.loadedModel(ModelName.Bat);
		if (bat)
			visual.applyBatModel(bat);
		visual.update(
			simulation.ambient,
			simulation.rig,
			simulation.clock.elapsed,
			config.current,
			!useExperienceUiStore.getState().loaded,
		);
	});

	return <primitive object={visual.group} />;
}
