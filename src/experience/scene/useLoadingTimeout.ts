import { useEffect } from "react";
import { VisibleStopwatch } from "@/analytics/VisibleStopwatch";
import type { ConfigStore } from "../config/ConfigStore";
import { useExperienceUiStore } from "../state/experienceUiStore";

// The wait counts only while the page is visible, since a background tab draws no frames to finish loading with.
export function useLoadingTimeout(config: ConfigStore): void {
	useEffect(() => {
		const wait = config.current.ui.loadingMaxWait * 1000;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const visible = new VisibleStopwatch(undefined, schedule);
		schedule();

		function schedule(): void {
			clearTimeout(timer);
			timer = visible.running
				? setTimeout(() => useExperienceUiStore.getState().finishLoading(true), Math.max(0, wait - visible.elapsed))
				: undefined;
		}

		return () => {
			clearTimeout(timer);
			visible.stop();
		};
	}, [config]);
}
