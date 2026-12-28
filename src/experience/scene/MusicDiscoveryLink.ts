import { findableTracks } from "@/music/catalogue";
import { useMusicStore } from "@/music/musicStore";
import type { DiscoveryDirector } from "../simulation/DiscoveryDirector";
import { DiscoveryPhase, DiscoveryType } from "../types/Discovery";

// Unlocks the next tune when a gramophone is revealed, then offers that tune to the visitor for as long as the spark
// stays in front of it. The music store is written only when the offer changes, never every frame.
export class MusicDiscoveryLink {
	private _discoveryId = 0;
	private _trackId: string | null = null;
	private _offered: string | null = null;
	private _foundTrackIds: readonly string[] | null = null;
	private _feckOffAi = false;

	update(discoveries: DiscoveryDirector, revealed: DiscoveryType | null): void {
		if (revealed === DiscoveryType.Music) {
			this._discoveryId = discoveries.active?.id ?? 0;
			this._trackId = useMusicStore.getState().trackFound()?.id ?? null;
		}
		this.followFindable(discoveries);

		const active = discoveries.active;
		const inFront = active !== null && active.id === this._discoveryId && active.phase === DiscoveryPhase.Revealed;
		const offered = inFront ? this._trackId : null;
		if (offered === this._offered)
			return;

		this._offered = offered;
		useMusicStore.getState().offer(offered);
	}

	// A gramophone appears only while a tune is left to find. A find in this tab or another changes that, and so does
	// Feck Off AI mode, so it is checked whenever either changes.
	private followFindable(discoveries: DiscoveryDirector): void {
		const { foundTrackIds, feckOffAi } = useMusicStore.getState();
		if (foundTrackIds === this._foundTrackIds && feckOffAi === this._feckOffAi)
			return;

		this._foundTrackIds = foundTrackIds;
		this._feckOffAi = feckOffAi;
		discoveries.setAvailable(DiscoveryType.Music, findableTracks(foundTrackIds, feckOffAi).length > 0);
	}

	dispose(): void {
		this._offered = null;
		useMusicStore.getState().offer(null);
	}
}
