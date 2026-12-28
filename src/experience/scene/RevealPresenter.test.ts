import { beforeEach, describe, expect, it } from "vitest";
import { CueKind, cueWords } from "@/content/cueAnnouncements";
import { discoveryAnnouncement } from "@/content/discoveryLabels";
import { discoveryNotes } from "@/content/discoveryNotes";
import { hiddenTracks } from "@/music/catalogue";
import { useMusicStore } from "@/music/musicStore";
import { defaultConfig, withConfig } from "../../test/configs";
import { settledTorch } from "../simulation/SparkLight";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { useRecentCardsStore } from "../state/recentCardsStore";
import { DiscoveryType } from "../types/Discovery";
import { RevealPresenter } from "./RevealPresenter";

const [firstHidden] = hiddenTracks([]);
const alwaysFirst = (): number => 0;
const torch = settledTorch();

function discoveries(id: number, inBeam: boolean): Parameters<RevealPresenter["followTorch"]>[0] {
	return { active: { id }, beamOnActive: () => inBeam };
}

describe("RevealPresenter", () => {
	beforeEach(() => {
		useExperienceUiStore.getState().reset();
		useMusicStore.getState().reset();
		useRecentCardsStore.getState().clear();
	});

	it("keeps the card it shows among the recent cards", () => {
		new RevealPresenter(alwaysFirst).present(DiscoveryType.Koala, defaultConfig);

		expect(useRecentCardsStore.getState().cards[0]).toMatchObject({
			type: DiscoveryType.Koala,
			note: discoveryNotes(DiscoveryType.Koala)[0],
		});
	});

	it("shows a card with one of the discovery's notes for as long as the setting says", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		const config = withConfig({ ui: { discoveryCardSeconds: 4.5 } });

		presenter.present(DiscoveryType.Koala, config);

		expect(useExperienceUiStore.getState().discoveryCard).toMatchObject({
			type: DiscoveryType.Koala,
			note: discoveryNotes(DiscoveryType.Koala)[0],
			duration: 4.5,
		});
	});

	it("shows a bus shelter scene's card, which holds the start of its story, for storyCardSeconds", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		const config = withConfig({ ui: { discoveryCardSeconds: 4.5, storyCardSeconds: 25 } });

		presenter.present(DiscoveryType.BogongMoths, config);

		expect(useExperienceUiStore.getState().discoveryCard).toMatchObject({ type: DiscoveryType.BogongMoths, duration: 25 });
	});

	it("never shows the same note twice in a row for a discovery", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		const shown: (string | undefined)[] = [];

		for (let reveal = 0; reveal < 4; reveal++) {
			presenter.present(DiscoveryType.Wombat, defaultConfig);
			shown.push(useExperienceUiStore.getState().discoveryCard?.note);
		}

		expect(shown.every((note, index) => index === 0 || note !== shown[index - 1])).toBe(true);
	});

	it("announces the discovery's sentence followed by the card's note", () => {
		const presenter = new RevealPresenter(alwaysFirst);

		presenter.present(DiscoveryType.Echidna, defaultConfig);

		const note = useExperienceUiStore.getState().discoveryCard?.note;
		expect(useExperienceUiStore.getState().announcement.text).toBe(`${discoveryAnnouncement(DiscoveryType.Echidna)} ${note}`);
	});

	it("announces a gramophone without a card, because its tune card stands in for one", () => {
		const presenter = new RevealPresenter(alwaysFirst);

		presenter.present(DiscoveryType.Music, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard).toBeNull();
		expect(useExperienceUiStore.getState().announcement.text).toBe(discoveryAnnouncement(DiscoveryType.Music));
	});

	it("only announces a reveal while a tune is on offer", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		useMusicStore.getState().offer(firstHidden?.id ?? null);

		presenter.present(DiscoveryType.Possum, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard).toBeNull();
		expect(useExperienceUiStore.getState().announcement.serial).toBe(1);
	});

	it("still shows the card when announcements are turned off", () => {
		const presenter = new RevealPresenter(alwaysFirst);

		presenter.present(DiscoveryType.Hiker, withConfig({ accessibility: { announceDiscoveries: false } }));

		expect(useExperienceUiStore.getState().announcement.serial).toBe(0);
		expect(useExperienceUiStore.getState().discoveryCard?.type).toBe(DiscoveryType.Hiker);
	});

	it("holds the card while the beam is on the discovery it names", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Koala, defaultConfig);

		presenter.followTorch(discoveries(7, true), torch, DiscoveryType.Koala, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard?.held).toBe(true);
	});

	it("releases the card once the beam leaves the discovery", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Koala, defaultConfig);
		presenter.followTorch(discoveries(7, true), torch, DiscoveryType.Koala, defaultConfig);

		presenter.followTorch(discoveries(7, false), torch, null, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard?.held).toBe(false);
	});

	it("does not hold the card for a different discovery in the beam", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Koala, defaultConfig);
		presenter.followTorch(discoveries(7, true), torch, DiscoveryType.Koala, defaultConfig);

		presenter.followTorch(discoveries(8, true), torch, null, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard?.held).toBe(false);
	});

	it("writes to the store only when the hold changes", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Koala, defaultConfig);
		presenter.followTorch(discoveries(7, true), torch, DiscoveryType.Koala, defaultConfig);
		const held = useExperienceUiStore.getState().discoveryCard;

		presenter.followTorch(discoveries(7, true), torch, null, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard).toBe(held);
	});

	it("gives way to a tune card, which takes the same place on screen", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Koala, defaultConfig);
		presenter.followTorch(discoveries(7, true), torch, DiscoveryType.Koala, defaultConfig);
		useMusicStore.getState().offer(firstHidden?.id ?? null);

		presenter.followTorch(discoveries(7, true), torch, null, defaultConfig);

		expect(useExperienceUiStore.getState().discoveryCard).toBeNull();
	});

	it("clears the card when the forest closes", () => {
		const presenter = new RevealPresenter(alwaysFirst);
		presenter.present(DiscoveryType.Tent, defaultConfig);

		presenter.dispose();

		expect(useExperienceUiStore.getState().discoveryCard).toBeNull();
	});

	it("asks the card to stay until closed when the visitor chose that", () => {
		const presenter = new RevealPresenter(alwaysFirst);

		presenter.present(DiscoveryType.Koala, withConfig({ ui: { cardsStay: true } }));

		expect(useExperienceUiStore.getState().discoveryCard?.stays).toBe(true);
	});

	describe("presentCue", () => {
		const eyes = cueWords[CueKind.Eyes];

		it("tells the visitor eyes glint ahead and how to reach them", () => {
			new RevealPresenter().presentCue(CueKind.Eyes, true, false, false, defaultConfig);

			expect(useExperienceUiStore.getState().announcement.text).toBe(`${eyes.seen} ${eyes.advice}`);
		});

		it("says the ride will stop by itself when it will", () => {
			new RevealPresenter().presentCue(CueKind.Eyes, true, false, true, defaultConfig);

			expect(useExperienceUiStore.getState().announcement.text).toBe(`${eyes.seen} ${eyes.rideAdvice}`);
		});

		it("says when the ride has stopped near the eyes", () => {
			new RevealPresenter().presentCue(CueKind.Eyes, false, true, false, defaultConfig);

			expect(useExperienceUiStore.getState().announcement.text).toBe(eyes.stopped);
		});

		it("names a bus shelter ahead, which has no eyes to glint", () => {
			new RevealPresenter().presentCue(CueKind.Shelter, true, false, false, defaultConfig);

			const shelter = cueWords[CueKind.Shelter];
			expect(useExperienceUiStore.getState().announcement.text).toBe(`${shelter.seen} ${shelter.advice}`);
		});

		it("says nothing when announcements are off", () => {
			new RevealPresenter().presentCue(CueKind.Eyes, true, true, false, withConfig({ accessibility: { announceDiscoveries: false } }));

			expect(useExperienceUiStore.getState().announcement.text).toBe("");
		});
	});
});
