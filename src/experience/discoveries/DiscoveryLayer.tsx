import { type ReactNode, useEffect, useRef, useState } from "react";
import { useExperience } from "../scene/ExperienceContext";
import { useSafeFrame } from "../scene/useSafeFrame";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { DiscoveryType } from "../types/Discovery";
import { DiscoveryStage, type StageInput } from "./DiscoveryStage";
import { useDiscoveryAssetsReady } from "./useDiscoveryAssetsReady";

const discoveryTypes = Object.values(DiscoveryType);

export function DiscoveryLayer(): ReactNode {
	const { simulation, sparkField, assets, config, loadingWork } = useExperience();
	const [stage] = useState(() => new DiscoveryStage(sparkField, assets, simulation.ground, (type, body) => {
		simulation.discoveries.setBody(type, body);
		simulation.discoveries.setLoaded(type, true);
	}));
	const input = useRef<StageInput>({
		active: null,
		view: simulation.rig,
		spark: simulation.spark.position,
		torch: simulation.light,
		light: config.current.light,
		settings: config.current.discoveries,
		motion: 1,
		time: 0,
		loading: true,
	});

	useEffect(() => () => stage.dispose(), [stage]);
	useEffect(() => loadingWork.add(() => stage.warmPending), [loadingWork, stage]);

	useDiscoveryAssetsReady(discoveryTypes, (type, variant) => stage.prepare(type, variant));

	useSafeFrame(() => {
		const frame = input.current;
		frame.active = simulation.discoveries.active;
		frame.light = config.current.light;
		frame.settings = config.current.discoveries;
		frame.motion = config.current.accessibility.motionScale;
		frame.time = simulation.clock.elapsed;
		frame.loading = !useExperienceUiStore.getState().loaded;
		stage.update(frame);
	});

	return <primitive object={stage.group} />;
}
