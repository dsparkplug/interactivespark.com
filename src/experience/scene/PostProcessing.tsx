import { useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo } from "react";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { BloomPipeline } from "./BloomPipeline";
import { useExperience } from "./ExperienceContext";
import { compileInParallel } from "./parallelCompile";
import { useNodeRenderer } from "./useNodeRenderer";
import { useSafeFrame } from "./useSafeFrame";

const renderPriority = 1;

// Takes over rendering (any positive useFrame priority does) to add bloom, which carries the spark's glow, or to draw
// the scene directly when bloom is off. The two paths draw to different targets, so every material needs its own
// pipeline for each, and switching at a quality step would compile them all at once. Behind the loading screen both
// paths are drawn each frame so both sets compile there, and the bloom pipeline is kept while bloom is off. It also
// draws the visitor fainting and coming round, so while that shows it is used, without bloom, even with bloom off.
export function PostProcessing(): ReactNode {
	const { config, simulation, loadingWork } = useExperience();
	const renderer = useNodeRenderer();
	const scene = useThree((state) => state.scene);
	const camera = useThree((state) => state.camera);
	const pipeline = useMemo(() => new BloomPipeline(renderer, scene, camera), [renderer, scene, camera]);

	useEffect(() => () => pipeline.dispose(), [pipeline]);
	useEffect(() => {
		const compile = compileInParallel(renderer, () => !useExperienceUiStore.getState().loaded);
		const stopWaiting = loadingWork.add(() => compile.pending);
		return () => {
			stopWaiting();
			compile.stop();
		};
	}, [renderer, loadingWork]);

	useSafeFrame(() => {
		const settings = config.current.postprocessing;
		const { faint } = simulation.discoveries;
		const loading = !useExperienceUiStore.getState().loaded;
		if (settings.bloomEnabled || faint.shown) {
			if (loading)
				renderer.render(scene, camera);
			pipeline.render(settings, faint);
		} else {
			if (loading)
				pipeline.render(settings, faint);
			renderer.render(scene, camera);
		}
	}, renderPriority);

	return null;
}
