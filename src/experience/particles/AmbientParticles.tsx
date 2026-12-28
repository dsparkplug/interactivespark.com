import { type ReactNode, useEffect } from "react";
import { useConfigSelector } from "../config/useConfigSelector";
import { useExperience } from "../scene/ExperienceContext";
import { useHighWaterMark } from "../scene/useHighWaterMark";
import { useNodeRenderer } from "../scene/useNodeRenderer";
import { useSafeFrame } from "../scene/useSafeFrame";

export function AmbientParticles(): ReactNode {
	const { config, particles } = useExperience();
	const renderer = useNodeRenderer();
	const wanted = useHighWaterMark(useConfigSelector(config, (current) => current.particles.count)) > 0;

	useEffect(() => () => particles.dispose(), [particles]);

	useSafeFrame(() => {
		if (!wanted)
			return;

		particles.sync(config.current);
		particles.step(renderer);
	});

	return wanted ? <primitive object={particles.sprite} /> : null;
}
