import { type CueKind, cueWords } from "@/content/cueAnnouncements";
import { discoveryAnnouncement } from "@/content/discoveryLabels";
import { discoveryNotes } from "@/content/discoveryNotes";
import { shelterStory } from "@/content/shelterStories";
import { useMusicStore } from "@/music/musicStore";
import type { ExperienceConfig } from "../config/schema";
import type { TorchLight } from "../discoveries/reach";
import { useExperienceUiStore } from "../state/experienceUiStore";
import { useRecentCardsStore } from "../state/recentCardsStore";
import type { ActiveDiscovery, DiscoveryType } from "../types/Discovery";

interface LitDiscoveries {
	readonly active: Readonly<Pick<ActiveDiscovery, "id">> | null;
	beamOnActive: (torch: Readonly<TorchLight>, config: ExperienceConfig) => boolean;
}

function tuneCardShowing(): boolean {
	const music = useMusicStore.getState();
	return music.offeredTrackId !== null || music.discChange !== null;
}

// Tells the visitor what a reveal found, with a card on screen and the same note through the live region. A tune card
// asks the visitor to act and takes the same place on screen, so it displaces the discovery card.
export class RevealPresenter {
	private readonly _lastNote = new Map<DiscoveryType, number>();
	private _cardDiscoveryId: number | null = null;

	constructor(private readonly _random: () => number = Math.random) {}

	present(type: DiscoveryType, config: ExperienceConfig): void {
		const note = this.pickNote(type);
		useRecentCardsStore.getState().record(type, note);
		const ui = useExperienceUiStore.getState();
		if (config.accessibility.announceDiscoveries) {
			const announcement = discoveryAnnouncement(type);
			ui.announce(note === null ? announcement : `${announcement} ${note}`);
		}

		if (note === null || tuneCardShowing())
			return;
		const seconds = shelterStory(type) ? config.ui.storyCardSeconds : config.ui.discoveryCardSeconds;
		ui.showDiscoveryCard(type, note, seconds, config.ui.cardsStay);
	}

	// Tells a visitor who may not see it what waits ahead, and when the ride has stopped near it. The advice depends on
	// whether the ride will stop by itself.
	presentCue(kind: CueKind, cued: boolean, stopped: boolean, rideStopsForEyes: boolean, config: ExperienceConfig): void {
		if (!config.accessibility.announceDiscoveries || (!cued && !stopped))
			return;

		const words = cueWords[kind];
		const parts: string[] = [];
		if (cued)
			parts.push(words.seen);
		if (stopped)
			parts.push(words.stopped);
		else
			parts.push(rideStopsForEyes ? words.rideAdvice : words.advice);
		useExperienceUiStore.getState().announce(parts.join(" "));
	}

	// Holds the card while the beam is on the discovery it names. The store is written only when that changes.
	followTorch(
		discoveries: Readonly<LitDiscoveries>,
		torch: Readonly<TorchLight>,
		revealed: DiscoveryType | null,
		config: ExperienceConfig,
	): void {
		const ui = useExperienceUiStore.getState();
		const card = ui.discoveryCard;
		if (card === null)
			return;

		if (tuneCardShowing()) {
			ui.clearDiscoveryCard();
			return;
		}

		const active = discoveries.active;
		if (revealed === card.type)
			this._cardDiscoveryId = active?.id ?? null;
		const held = active !== null && active.id === this._cardDiscoveryId && discoveries.beamOnActive(torch, config);
		if (held !== card.held)
			ui.holdDiscoveryCard(held);
	}

	dispose(): void {
		useExperienceUiStore.getState().clearDiscoveryCard();
	}

	// Picks among every note but the last one shown for the type, so the same note never comes up twice in a row.
	private pickNote(type: DiscoveryType): string | null {
		const notes = discoveryNotes(type);
		if (notes.length === 0)
			return null;

		const last = this._lastNote.get(type);
		const avoidLast = last !== undefined && notes.length > 1;
		const choices = avoidLast ? notes.length - 1 : notes.length;
		let index = Math.min(Math.floor(this._random() * choices), choices - 1);
		if (avoidLast && index >= last)
			index++;
		this._lastNote.set(type, index);
		return notes[index] ?? null;
	}
}
