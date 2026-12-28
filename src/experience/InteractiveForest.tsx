import "./scene/threeElements";
import { Canvas } from "@react-three/fiber";
import { lazy, type ReactNode, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { PCFShadowMap } from "three/webgpu";
import { analytics } from "@/analytics/analytics";
import { errorEvent } from "@/analytics/errorEvent";
import { useExperienceAnalytics } from "@/analytics/useExperienceAnalytics";
import { comfortLayer, useComfortStore } from "@/comfort/comfortStore";
import { FallbackScene } from "@/components/ui/FallbackScene";
import { controlsDescription } from "@/content/controls";
import { useAssetPreload } from "./assets/useAssetPreload";
import { ConfigLayerId } from "./config/resolveConfig";
import { restartSettingsDiffer } from "./config/settingPaths";
import { forestElementId } from "./forestElementId";
import { attachInputs } from "./input/attachInputs";
import { EdgePointer } from "./input/EdgePointer";
import { AssetHold } from "./scene/AssetHold";
import { canRender, createRenderer } from "./scene/createRenderer";
import { carryOver, createRuntime } from "./scene/createRuntime";
import { ExperienceContext } from "./scene/ExperienceContext";
import { ExperienceErrorBoundary } from "./scene/ExperienceErrorBoundary";
import { ForestScene } from "./scene/ForestScene";
import { LoadingMonitor } from "./scene/LoadingMonitor";
import { useLoadingTimeout } from "./scene/useLoadingTimeout";
import { useRenderPixelRatio } from "./scene/useRenderPixelRatio";
import { useSparkTestHook } from "./scene/useSparkTestHook";
import { useExperienceUiStore } from "./state/experienceUiStore";
import type { ExperienceParams } from "./types/ExperienceParams";
import { RendererBackend } from "./types/RendererBackend";
import styles from "./InteractiveForest.module.css";

export interface InteractiveForestProps {
	params: ExperienceParams;
	reducedMotion: boolean;
	loadElapsed: () => number;
}

const TuningPanel = lazy(() => import("./dev/TuningPanel"));
const StatsMonitor = lazy(() => import("./dev/StatsMonitor"));
const FrameLog = lazy(() => import("./dev/FrameLog"));
const LightOutline = lazy(() => import("./dev/LightOutline"));
const ModelPreview = lazy(() => import("./dev/ModelPreview"));

const cameraNear = 0.05;
const cameraFar = 220;
// React Three Fiber otherwise requests PCFSoftShadowMap, which the node renderer no longer supports.
const shadowSettings = { enabled: false, type: PCFShadowMap };

export default function InteractiveForest({ params, reducedMotion, loadElapsed }: InteractiveForestProps): ReactNode {
	const rootRef = useRef<HTMLElement>(null);
	const renderer = useExperienceUiStore((state) => state.renderer);
	const setRenderer = useExperienceUiStore((state) => state.setRenderer);
	const [supported] = useState(() => canRender(params.renderer));
	const showCanvas = supported && renderer !== RendererBackend.Fallback;
	const [runtime, setRuntime] = useState(() => createRuntime(params, reducedMotion));
	const [generation, setGeneration] = useState(0);
	// The tuning panel keeps the restart callback it mounted with, so a restart reads reduced motion from here.
	const latestReducedMotion = useRef(reducedMotion);
	// The Canvas applies its dpr prop again on every render, such as after a resize, so the prop is the only owner of the ratio.
	const pixelRatio = useRenderPixelRatio(runtime.config);
	const descriptionId = useId();

	useExperienceAnalytics(runtime.config, reducedMotion, loadElapsed);

	// A browser that cannot render falls back at once, test mode finishes loading at once, and leaving resets the
	// overlay's state.
	useEffect(() => {
		if (!supported)
			setRenderer(RendererBackend.Fallback);
		if (params.test)
			useExperienceUiStore.getState().finishLoading();
		return () => useExperienceUiStore.getState().reset();
	}, [supported, params.test, setRenderer]);

	useLoadingTimeout(runtime.config);
	useAssetPreload(runtime, showCanvas);

	// A renderer that fails to start never mounts the canvas, so AssetHold never releases the downloads.
	useEffect(() => {
		if (renderer === RendererBackend.Fallback)
			runtime.assets.release();
	}, [renderer, runtime]);

	// A setting that shapes what the forest builds once, such as the trail, applies by building a new forest in the
	// same canvas, keeping the seed, the quality level and the developer overrides.
	const restart = useCallback((developer: unknown) => {
		setRuntime(createRuntime(params, latestReducedMotion.current, carryOver(runtime, developer)));
		setGeneration((value) => value + 1);
	}, [params, runtime]);

	// The reduced-motion layer sets jump chance to 0, which the trail reads only when it is built. The fallback scene
	// draws no forest, so it builds none.
	useEffect(() => {
		latestReducedMotion.current = reducedMotion;
		const before = runtime.config.current;
		runtime.config.setReducedMotion(reducedMotion);
		if (showCanvas && restartSettingsDiffer(before, runtime.config.current))
			restart(runtime.config.getLayer(ConfigLayerId.Developer));
	}, [runtime, reducedMotion, restart, showCanvas]);

	// The runtime starts with the visitor's comfort settings, and takes any change to them at once.
	useEffect(() => useComfortStore.subscribe((comfort) => {
		runtime.config.setLayer(ConfigLayerId.Comfort, comfortLayer(comfort));
	}), [runtime]);

	// The Ride button asks through the UI store, because the overlay never reaches into the forest. The ride starts or
	// stops at once, so a key pressed straight after the button acts on the ride the button asked for.
	useEffect(() => useExperienceUiStore.subscribe((state) => {
		if (state.rideRequest === null)
			return;

		if (state.rideRequest)
			runtime.simulation.ride.start();
		else
			runtime.simulation.ride.stop();
		state.clearRideRequest();
	}), [runtime]);

	// Only the forest's canvas hides the cursor, so the fallback scene needs no marker for it.
	useEffect(() => {
		const root = rootRef.current;
		if (!root)
			return undefined;

		const marker = showCanvas ? [new EdgePointer(() => runtime.config.current, styles.edgePointer ?? "")] : [];
		return attachInputs([...runtime.inputs, ...marker], root);
	}, [runtime, showCanvas]);

	useSparkTestHook(runtime, params.test);

	const handleRendererFailure = useCallback((error: unknown) => {
		analytics.track(errorEvent(error));
		setRenderer(RendererBackend.Fallback);
	}, [setRenderer]);

	const createGl = useCallback(async ({ canvas }: { canvas: unknown }) => {
		if (!(canvas instanceof HTMLCanvasElement))
			throw new Error("The interactive forest needs an on-screen canvas.");

		const result = await createRenderer(canvas, params.renderer, handleRendererFailure);
		setRenderer(result.backend);
		return result.renderer;
	}, [params.renderer, setRenderer, handleRendererFailure]);

	return (
		<section
			ref={rootRef}
			id={forestElementId}
			className={styles.root}
			data-renderer={renderer}
			data-reduced-motion={reducedMotion}
			role="application"
			aria-label="Interactive forest"
			aria-describedby={descriptionId}
			tabIndex={0}
		>
			<p id={descriptionId} className="visually-hidden">{controlsDescription}</p>
			{showCanvas
				? (
					<ExperienceErrorBoundary onRendererFailure={handleRendererFailure}>
						<Canvas
							className={styles.canvas}
							gl={createGl}
							shadows={shadowSettings}
							dpr={pixelRatio}
							camera={{ near: cameraNear, far: cameraFar, fov: runtime.config.current.travel.fov }}
						>
							<ExperienceContext key={generation} value={runtime}>
								{params.preview
									? (
										<Suspense fallback={null}>
											<ModelPreview
												preview={params.preview}
												scales={params.previewScales}
												eyeshine={params.previewEyeshine}
												threat={params.previewThreat}
											/>
										</Suspense>
									)
									: <ForestScene />}
								<AssetHold />
								<LoadingMonitor />
								{params.debug && <Suspense fallback={null}><StatsMonitor /><FrameLog /></Suspense>}
								{params.debug && <Suspense fallback={null}><LightOutline /></Suspense>}
							</ExperienceContext>
						</Canvas>
					</ExperienceErrorBoundary>
				)
				: <FallbackScene />}
			{params.debug && (
				<Suspense fallback={null}>
					<TuningPanel key={generation} config={runtime.config} onRestart={restart} />
				</Suspense>
			)}
		</section>
	);
}
