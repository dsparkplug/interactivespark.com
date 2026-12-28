import { type ReactNode, useEffect, useMemo } from "react";
import { useConfigSelector } from "../config/useConfigSelector";
import { useExperience } from "../scene/ExperienceContext";
import { useHighWaterMark } from "../scene/useHighWaterMark";
import { useSafeFrame } from "../scene/useSafeFrame";
import { TrailRibbon } from "./TrailRibbon";

export function SparkTrail(): ReactNode {
	const { simulation, config } = useExperience();
	const maxPoints = useConfigSelector(config, (current) => current.trail.maxPoints);
	const capacity = useHighWaterMark(maxPoints + 1);
	const ribbon = useMemo(() => new TrailRibbon(capacity), [capacity]);

	useEffect(() => () => ribbon.dispose(), [ribbon]);

	useSafeFrame((state) => {
		ribbon.update(
			simulation.trail,
			simulation.spark.position,
			state.camera.position,
			simulation.clock.elapsed,
			config.current.trail,
			simulation.light.lit,
		);
	});

	return <primitive object={ribbon.mesh} />;
}
