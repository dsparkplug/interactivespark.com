import { type ReactNode, useEffect, useRef } from "react";
import Stats from "stats-gl";
import { TimestampQuery } from "three/webgpu";
import { useNodeRenderer } from "../scene/useNodeRenderer";
import { useSafeFrame } from "../scene/useSafeFrame";

// Frame-rate monitor for development, loaded only with ?debug. Where the device supports timestamp queries it also
// shows GPU time per frame, read back from the previous frame's queries.
export default function StatsMonitor(): ReactNode {
	const renderer = useNodeRenderer();
	const stats = useRef<Stats | null>(null);
	const timed = useRef(false);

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
		timed.current = trackGPU;
		return () => {
			stats.current = null;
			monitor.dispose();
			Reflect.deleteProperty(renderer.info, "reset");
		};
	}, [renderer]);

	// Reading the timings back fails once the device is lost, and then stops.
	const stopTiming = (): void => {
		timed.current = false;
	};

	useSafeFrame(() => {
		stats.current?.update();
		if (timed.current) {
			renderer.resolveTimestampsAsync(TimestampQuery.RENDER).catch(stopTiming);
			renderer.resolveTimestampsAsync(TimestampQuery.COMPUTE).catch(stopTiming);
		}
	});

	return null;
}
