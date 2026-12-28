import { beforeEach, describe, expect, it } from "vitest";
import { catalogue, hiddenTracks } from "@/music/catalogue";
import { useMusicStore } from "@/music/musicStore";
import { eagerConfig } from "../../test/configs";
import { holdOnTrack, pointAway, travelThenPause } from "../../test/guideSpark";
import { firstSeedThat } from "../../test/seeds";
import { Simulation } from "../simulation/Simulation";
import { DiscoveryPhase, DiscoveryType } from "../types/Discovery";
import { MusicDiscoveryLink } from "./MusicDiscoveryLink";

const [firstHidden] = hiddenTracks([]);

// Not every pause leaves room for a gramophone, so it is given a few.
function pausesUntilPlaced(simulation: Simulation): DiscoveryType | null {
	for (let pause = 0; pause < 4; pause++) {
		travelThenPause(simulation, 4, 1.2);
		const { active } = simulation.discoveries;
		if (active)
			return active.type;
	}
	return null;
}

describe("MusicDiscoveryLink", () => {
	beforeEach(() => {
		useMusicStore.getState().reset();
	});

	// Each attempt starts from an empty music store, so a seed that reveals nothing leaves no trace.
	function reveal(type: DiscoveryType): { simulation: Simulation; link: MusicDiscoveryLink } {
		return firstSeedThat((seed) => {
			useMusicStore.getState().reset();
			const simulation = new Simulation(seed, () => eagerConfig, { discoveryTypes: [type] });
			const link = new MusicDiscoveryLink();
			const follow = (): void => link.update(simulation.discoveries, simulation.discoveries.consumeReveal());
			holdOnTrack(simulation, 4, follow);
			pointAway(simulation, 6, follow);
			return simulation.discoveries.active?.phase === DiscoveryPhase.Revealed ? { simulation, link } : null;
		});
	}

	it("unlocks the next tune and offers it while the spark stays in front of the gramophone", () => {
		const { simulation } = reveal(DiscoveryType.Music);

		expect(simulation.discoveries.active?.phase).toBe(DiscoveryPhase.Revealed);
		expect(useMusicStore.getState().foundTrackIds).toEqual([firstHidden?.id]);
		expect(useMusicStore.getState().offeredTrackId).toBe(firstHidden?.id);
	});

	it("withdraws the offer once the visitor moves on", () => {
		const { simulation, link } = reveal(DiscoveryType.Music);
		const offered = useMusicStore.getState().offeredTrackId;

		holdOnTrack(simulation, 4, () => link.update(simulation.discoveries, simulation.discoveries.consumeReveal()));

		expect(offered).toBe(firstHidden?.id);
		expect(useMusicStore.getState().offeredTrackId).toBeNull();
	});

	it("unlocks nothing when another kind of discovery is revealed", () => {
		const { simulation } = reveal(DiscoveryType.Koala);

		expect(simulation.discoveries.active?.phase).toBe(DiscoveryPhase.Revealed);
		expect(useMusicStore.getState().foundTrackIds).toEqual([]);
		expect(useMusicStore.getState().offeredTrackId).toBeNull();
	});

	it("stops placing gramophones while Feck Off AI mode leaves no tune to find, and places them again once it is off", () => {
		const simulation = new Simulation(21, () => eagerConfig, { discoveryTypes: [DiscoveryType.Music] });
		const link = new MusicDiscoveryLink();
		const nonAi = catalogue.filter((track) => !track.aiGenerated).map((track) => track.id);
		useMusicStore.getState().setFeckOffAi(true);
		useMusicStore.setState({ foundTrackIds: nonAi });

		link.update(simulation.discoveries, null);
		const placedWhileOn = pausesUntilPlaced(simulation);
		useMusicStore.getState().setFeckOffAi(false);
		link.update(simulation.discoveries, null);
		const placedOnceOff = pausesUntilPlaced(simulation);

		expect(placedWhileOn).toBeNull();
		expect(placedOnceOff).toBe(DiscoveryType.Music);
	});

	it("withdraws the offer when the forest closes", () => {
		const { link } = reveal(DiscoveryType.Music);
		const offered = useMusicStore.getState().offeredTrackId;

		link.dispose();

		expect(offered).toBe(firstHidden?.id);
		expect(useMusicStore.getState().offeredTrackId).toBeNull();
	});
});
