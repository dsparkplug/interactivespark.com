import { type ReactNode, useEffect, useState } from "react";
import { analytics } from "@/analytics/analytics";
import { CueKind } from "@/content/cueAnnouncements";
import { AnalyticsEventName } from "@/types/Analytics";
import { applyInputs } from "../simulation/applyInputs";
import { useDiscoveryTallyStore } from "../state/discoveryTallyStore";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { useExperience } from "./ExperienceContext";
import { MusicDiscoveryLink } from "./MusicDiscoveryLink";
import { RevealPresenter } from "./RevealPresenter";
import { useSafeFrame } from "./useSafeFrame";

export const simulationPriority = -10;

// The single place the simulation advances. It runs before every other frame callback.
export function SimulationDriver(): ReactNode {
	const { simulation, config, sparkField, inputs } = useExperience();
	const [musicLink] = useState(() => new MusicDiscoveryLink());
	const [presenter] = useState(() => new RevealPresenter());

	useEffect(() => () => musicLink.dispose(), [musicLink]);
	useEffect(() => () => presenter.dispose(), [presenter]);

	useSafeFrame((state, rawDelta) => {
		const current = config.current;
		simulation.setViewport(state.size.width / Math.max(1, state.size.height), current.travel.fov);

		applyInputs(inputs, simulation, rawDelta);
		simulation.tick(rawDelta);
		sparkField.update(simulation, current, simulation.clock.delta);

		const ui = useExperienceUiStore.getState();
		if (ui.hintVisible && simulation.travel.distance > current.ui.hintDismissDistance)
			ui.dismissHint();
		const { ride } = simulation;
		const { easyMovement, stopForEyes } = current.accessibility;
		if (ui.rideAvailable !== easyMovement)
			ui.setRideAvailable(easyMovement);
		if (ui.riding !== simulation.rideGoing)
			ui.setRiding(simulation.rideGoing);
		const stopped = ride.consumeStoppedNearEyes();
		const cueKind = simulation.discoveries.active?.scene ? CueKind.Shelter : CueKind.Eyes;
		presenter.presentCue(cueKind, simulation.discoveries.consumeCue(), stopped, easyMovement && stopForEyes && ride.active, current);

		const revealed = simulation.discoveries.consumeReveal();
		if (revealed) {
			presenter.present(revealed, current);
			analytics.track({ name: AnalyticsEventName.DiscoveryRevealed, item: revealed });
			useDiscoveryTallyStore.getState().record(revealed);
		}
		presenter.followTorch(simulation.discoveries, simulation.light, revealed, current);
		musicLink.update(simulation.discoveries, revealed);
	}, simulationPriority);

	return null;
}
