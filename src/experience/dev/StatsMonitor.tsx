import { addAfterEffect, addEffect } from "@react-three/fiber";
import { type ReactNode, useEffect, useRef } from "react";
import Stats from "stats-gl";
import { useNodeRenderer } from "../scene/useNodeRenderer";
import { useSafeFrame } from "../scene/useSafeFrame";
import { FrameTimer } from "./FrameTimer";

// Frame-rate monitor for development, loaded only with ?debug. Where the device supports timestamp queries it also
// shows GPU time per frame, read back from an earlier frame's queries.
export default function StatsMonitor(): ReactNode {
	const renderer = useNodeRenderer();
	const stats = useRef<Stats | null>(null);

	// stats-gl wraps renderer.info.reset to time each frame and never unwraps it, so a remount would time every frame
	// once more for each earlier monitor. The renderer is already initialised, so init wraps it before returning, as an
	// own property over three's method, and the cleanup deletes the wrapper.
	useEffect(() => {
		const trackGPU = renderer.hasFeature("timestamp-query");
		const monitor = new Stats({ trackGPU, horizontal: true });
		monitor.init(renderer).catch((error: unknown) => {
			console.warn("The frame-rate monitor could not start.", error);
		});
		document.body.appendChild(monitor.dom);
		stats.current = monitor;
		const frameTimer = new FrameTimer(renderer);
		const stopBeginning = addEffect(() => frameTimer.begin());
		const stopEnding = addAfterEffect(() => frameTimer.end());
		return () => {
			stats.current = null;
			stopBeginning();
			stopEnding();
			frameTimer.end();
			monitor.dispose();
			Reflect.deleteProperty(renderer.info, "reset");
		};
	}, [renderer]);

	useSafeFrame(() => {
		stats.current?.update();
	});

	return null;
}
