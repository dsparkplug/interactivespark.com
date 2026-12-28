import { useEffect, useState } from "react";
import type { ConfigStore } from "../config/ConfigStore";
import { useConfigSelector } from "../config/useConfigSelector";
import { clamp } from "../shared/math";

function devicePixelRatio(): number {
	return window.devicePixelRatio || 1;
}

// The screen's ratio, at least 1 and capped by pixelRatioMax, then scaled by renderScale so a lower quality level
// draws fewer pixels even on a screen at 100% scaling.
export function renderPixelRatio(device: number, pixelRatioMax: number, renderScale: number): number {
	return clamp(device, 1, pixelRatioMax) * renderScale;
}

// It follows the window to a screen of another density and browser zoom.
export function useRenderPixelRatio(config: ConfigStore): number {
	const pixelRatioMax = useConfigSelector(config, (current) => current.quality.pixelRatioMax);
	const renderScale = useConfigSelector(config, (current) => current.quality.renderScale);
	const [device, setDevice] = useState(devicePixelRatio);

	useEffect(() => {
		const query = window.matchMedia(`(resolution: ${device}dppx)`);
		const update = (): void => setDevice(devicePixelRatio());
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, [device]);

	return renderPixelRatio(device, pixelRatioMax, renderScale);
}
