export interface ChunkWindowSettings {
	length: number;
	ahead: number;
	behind: number;
}

export function chunkSlotCount(settings: Pick<ChunkWindowSettings, "ahead" | "behind">): number {
	return settings.ahead + settings.behind + 1;
}

// The set of chunk indices around the traveller, and a stable slot for each. Consecutive indices map to distinct
// slots, so when the window slides by one the new chunk takes exactly the slot the old one gave up.
export class ChunkWindow {
	readonly slotCount: number;
	private readonly _settings: ChunkWindowSettings;

	constructor(settings: ChunkWindowSettings) {
		this._settings = { ...settings };
		this.slotCount = chunkSlotCount(settings);
	}

	get length(): number {
		return this._settings.length;
	}

	get ahead(): number {
		return this._settings.ahead;
	}

	get behind(): number {
		return this._settings.behind;
	}

	currentIndex(distance: number): number {
		return Math.floor(distance / this._settings.length);
	}

	slotFor(index: number): number {
		return ((index % this.slotCount) + this.slotCount) % this.slotCount;
	}
}
