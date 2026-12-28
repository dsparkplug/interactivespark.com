import { type ReactNode, useEffect, useMemo } from "react";
import { useConfigSelector } from "../config/useConfigSelector";
import { useExperience } from "../scene/ExperienceContext";
import { useHighWaterMark } from "../scene/useHighWaterMark";
import { useSafeFrame } from "../scene/useSafeFrame";
import { BackdropVisual } from "./BackdropVisual";

export function Backdrop(): ReactNode {
	const { simulation, config, sparkField } = useExperience();
	const starCapacity = useHighWaterMark(useConfigSelector(config, (current) => current.backdrop.starCount));
	const ridgeLayers = useConfigSelector(config, (current) => current.backdrop.ridgeLayers);
	const ridgeHeight = useConfigSelector(config, (current) => current.backdrop.ridgeHeight);
	const escarpmentHeight = useConfigSelector(config, (current) => current.backdrop.escarpmentHeight);
	const backdrop = useMemo(
		() => new BackdropVisual({ seed: simulation.seed, starCapacity, ridgeLayers, ridgeHeight, escarpmentHeight }, sparkField),
		[simulation, sparkField, starCapacity, ridgeLayers, ridgeHeight, escarpmentHeight],
	);

	useEffect(() => () => backdrop.dispose(), [backdrop]);

	useSafeFrame(() => backdrop.update(simulation.rig.position, config.current));

	return <primitive object={backdrop.group} />;
}
