import { type ReactNode, useEffect, useRef } from "react";
import { useQualityLevel } from "../config/useConfigSelector";
import type { Boardwalk } from "../procedural/TrailProfile";
import { useExperience } from "../scene/ExperienceContext";
import { useNodeRenderer } from "../scene/useNodeRenderer";
import { useSafeFrame } from "../scene/useSafeFrame";
import type { Simulation } from "../simulation/Simulation";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { DiscoveryOrigin } from "../types/Discovery";
import { gpuFrameTime } from "./FrameTimer";

const longFrameMs = 50;
// A frame counts as a stutter only when it is this many times as long as the average over the second before it, so a
// stretch of uniformly slow frames gives one line a second rather than one a frame.
const spikeFactor = 2.5;
const origins = Object.values(DiscoveryOrigin);
const rollLabels: Record<DiscoveryOrigin, string> = {
	[DiscoveryOrigin.Pause]: "a pause discovery",
	[DiscoveryOrigin.Travel]: "a cue",
};

interface FrameTally {
	since: number;
	frames: number;
	seconds: number;
	fps: number;
	geometries: number;
	textures: number;
	span: Boardwalk;
	placementFailures: Record<DiscoveryOrigin, number>;
}

function log(message: string): void {
	// The debug telemetry exists to be read in the console, which the lint rule keeps out of the shipped experience.
	// eslint-disable-next-line no-console
	console.info(message);
}

// A device without timestamp queries reports 0, so the time is left out rather than shown as zero.
function gpuTime(ms: number): string | null {
	return ms > 0 ? `gpu ${ms.toFixed(1)} ms` : null;
}

// A frame that took `ms` milliseconds, `at` seconds after the loading screen lifted, during which the renderer
// created the given numbers of geometries and textures.
interface SlowFrame {
	ms: number;
	at: number;
	simulation: Simulation;
	tally: FrameTally;
	geometries: number;
	textures: number;
	gpuMs: number;
}

function describeFrame({ ms, at, simulation, tally, geometries, textures, gpuMs }: SlowFrame): string {
	const snapshot = simulation.snapshot();
	const parts = [snapshot.movementState, `${snapshot.travelDistance.toFixed(0)} m`];
	if (snapshot.discovery)
		parts.push(`discovery ${snapshot.discovery.type}`);
	if (snapshot.flyerActive)
		parts.push("bat");
	if (snapshot.airborne)
		parts.push("airborne");
	if (simulation.ground.profile.boardwalkAt(snapshot.travelDistance, tally.span))
		parts.push("boardwalk");
	if (geometries > 0)
		parts.push(`+${geometries} geometries`);
	if (textures > 0)
		parts.push(`+${textures} textures`);
	const gpu = gpuTime(gpuMs);
	if (gpu)
		parts.push(gpu);
	return `[frame] ${ms.toFixed(0)} ms at ${at.toFixed(1)} s: ${parts.join(", ")}`;
}

// Development aid loaded only with ?debug. Once the loading screen lifts, it logs each stutter with what the forest was
// doing, each second whose frame rate is below quality.lowerFps, and each quality step. Times are seconds since the
// loading screen lifted. It also logs each roll that found nowhere to place a discovery.
export default function FrameLog(): ReactNode {
	const { config, simulation } = useExperience();
	const renderer = useNodeRenderer();
	const level = useQualityLevel(config);
	const previousLevel = useRef(level);
	const tallyRef = useRef<FrameTally>({
		since: -1,
		frames: 0,
		seconds: 0,
		fps: 0,
		geometries: 0,
		textures: 0,
		span: { start: 0, end: 0 },
		placementFailures: { [DiscoveryOrigin.Pause]: 0, [DiscoveryOrigin.Travel]: 0 },
	});
	// The first frame after the tab is shown again spans the whole time it was hidden, which is not a stutter.
	const resumed = useRef(false);

	useEffect(() => {
		const handleVisibility = (): void => {
			if (document.visibilityState === "visible")
				resumed.current = true;
		};
		document.addEventListener("visibilitychange", handleVisibility);
		return () => document.removeEventListener("visibilitychange", handleVisibility);
	}, []);

	useEffect(() => {
		if (level !== previousLevel.current)
			log(`[quality] ${previousLevel.current} → ${level} at about ${tallyRef.current.fps.toFixed(0)} fps`);
		previousLevel.current = level;
	}, [level]);

	useSafeFrame((_, delta) => {
		const tally = tallyRef.current;
		const { memory } = renderer.info;
		const newGeometries = memory.geometries - tally.geometries;
		const newTextures = memory.textures - tally.textures;
		tally.geometries = memory.geometries;
		tally.textures = memory.textures;
		if (!useExperienceUiStore.getState().loaded)
			return;
		for (const origin of origins) {
			const failures = simulation.discoveries.placementFailures[origin];
			if (failures > tally.placementFailures[origin])
				log(`[discovery] nowhere found to place ${rollLabels[origin]} (${failures} so far)`);
			tally.placementFailures[origin] = failures;
		}
		if (resumed.current) {
			resumed.current = false;
			tally.frames = 0;
			tally.seconds = 0;
			return;
		}

		const now = performance.now();
		if (tally.since < 0)
			tally.since = now;
		const at = (now - tally.since) / 1000;
		const ms = delta * 1000;
		if (ms >= longFrameMs && (tally.fps === 0 || ms >= (spikeFactor * 1000) / tally.fps)) {
			const gpuMs = gpuFrameTime(renderer);
			log(describeFrame({ ms, at, simulation, tally, geometries: newGeometries, textures: newTextures, gpuMs }));
		}

		tally.frames++;
		tally.seconds += delta;
		if (tally.seconds < 1)
			return;

		tally.fps = tally.frames / tally.seconds;
		tally.frames = 0;
		tally.seconds = 0;
		const settings = config.current.quality;
		if (tally.fps < settings.lowerFps) {
			const fps = tally.fps.toFixed(0);
			const parts = [`${fps} fps over the second to ${at.toFixed(1)} s at ${config.qualityLevel} quality`];
			const gpu = gpuTime(gpuFrameTime(renderer));
			if (gpu)
				parts.push(gpu);
			log(`[frames] ${parts.join(", ")}`);
		}
	});

	return null;
}
