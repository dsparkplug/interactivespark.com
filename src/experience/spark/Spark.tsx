import { type ReactNode, useEffect, useState } from "react";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { SparkVisual } from "./SparkVisual";

export function Spark(): ReactNode {
	const { simulation, config } = useExperience();
	const [visual] = useState(() => new SparkVisual());

	useEffect(() => () => visual.dispose(), [visual]);

	useSafeFrame(() => visual.update(simulation, config.current.spark));

	return <primitive object={visual.group} />;
}
