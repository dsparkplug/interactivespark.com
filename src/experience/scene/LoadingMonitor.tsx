import { type ReactNode, useState } from "react";
import { LoadingGate } from "../assets/LoadingGate";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { useExperience } from "./ExperienceContext";
import { useSafeFrame } from "./useSafeFrame";

// Tells the page when the forest is ready to be seen: every download has settled and every model that appears later
// has been drawn once to compile its shaders. It runs inside the frame loop, so it only finishes once the renderer is
// drawing, and it writes to the UI store only when the progress changes.
export function LoadingMonitor(): ReactNode {
	const { assets, config, loadingWork } = useExperience();
	const [gate] = useState(() => new LoadingGate());

	useSafeFrame(() => {
		const ui = useExperienceUiStore.getState();
		if (ui.loaded)
			return;

		const progress = assets.progress;
		if (progress > ui.loadProgress)
			ui.setLoadProgress(progress);
		if (gate.update(assets.pending + loadingWork.pending, config.current.ui.loadingSettleFrames))
			ui.finishLoading();
	});

	return null;
}
