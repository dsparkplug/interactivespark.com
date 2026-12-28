import { getAtPath } from "../config/deepMerge";
import { ApplyMode, type ExperienceConfig } from "../config/schema";
import { settingPaths } from "../config/settingPaths";
import { ChunkWindow } from "../procedural/ChunkWindow";
import { type BareChunks, buildChunk, generateChunk } from "../procedural/forestChunk";
import type { GroundSurface } from "../procedural/GroundSurface";
import { chunksSeen } from "../procedural/plantGrid";
import type { ForestChunk } from "../types/ForestChunk";

const forestGroups = [
	"chunks",
	"trees",
	"rocks",
	"stumps",
	"grass",
	"mushrooms",
	"plants",
	"discoveries",
	"ambient",
	"singletrack",
	"palette",
] as const;

type ForestConfig = Pick<ExperienceConfig, (typeof forestGroups)[number] | "spark">;

// Chunks are rebuilt when a Rebuild setting in these groups changes. Restart settings rebuild the whole forest instead.
// The plants also keep clear of the lowest the spark flies, which is a live setting of the spark's own.
const forestKeys = [...settingPaths(ApplyMode.Rebuild, forestGroups), ["spark", "minHeight"]];

function forestSignature(config: ForestConfig): string {
	return JSON.stringify(forestKeys.map((path) => getAtPath(config, path)));
}

interface ChunkBuild {
	index: number;
	slot: number;
	steps: Generator<void, ForestChunk>;
	signature: string;
}

// Keeps the chunks around the traveller generated. Each slot carries a version that changes whenever its contents
// change, so renderers can refill only the slots that moved. Once the window is full, the chunk that slides in at
// the far end is a long way from the traveller, so it is built a pass per frame rather than in one frame. A change
// to the forest settings, such as a quality step, keeps the chunks on show and rebuilds them one at a time.
export class ForestStream {
	private readonly _seed: number;
	private readonly _ground: GroundSurface;
	private _window: ChunkWindow | null = null;
	private _slots: (ForestChunk | null)[] = [];
	private _versions: number[] = [];
	private _signature = "";
	private _windowSignature = "";
	private _stale: boolean[] = [];
	private _source: ForestConfig | null = null;
	private _generation = 0;
	private _build: ChunkBuild | null = null;
	// Replaced rather than emptied when the settings change, so a build under way keeps the ones it started with.
	private _bareChunks: BareChunks = new Map();
	private _forgottenAround = Number.NaN;

	constructor(seed: number, ground: GroundSurface) {
		this._seed = seed;
		this._ground = ground;
	}

	get slotCount(): number {
		return this._slots.length;
	}

	chunkAt(slot: number): ForestChunk | null {
		return this._slots[slot] ?? null;
	}

	versionAt(slot: number): number {
		return this._versions[slot] ?? -1;
	}

	update(distance: number, config: ForestConfig): void {
		this.refreshConfig(config);
		const window = this._window;
		if (!window)
			return;

		const current = window.currentIndex(distance);
		const furthest = current + window.ahead;
		for (let index = current - window.behind; index <= furthest; index++) {
			const slot = window.slotFor(index);
			const chunk = this._slots[slot];
			if (this._build?.index === index)
				continue;

			if (chunk?.index === index) {
				if (this._stale[slot] && !this._build)
					this.startBuild(index, slot, config);
				continue;
			}

			if (index > current && index === furthest && chunk) {
				this.startBuild(index, slot, config);
				this.place(slot, null);
				continue;
			}

			if (this._build?.slot === slot)
				this._build = null;
			this.place(slot, generateChunk(index, this._seed, this._ground, config, this._bareChunks));
		}
		this.continueBuild();
		if (current !== this._forgottenAround)
			this.forgetBareChunks(current, window);
	}

	private startBuild(index: number, slot: number, config: ForestConfig): void {
		const steps = buildChunk(index, this._seed, this._ground, config, this._bareChunks);
		this._build = { index, slot, steps, signature: this._signature };
	}

	private continueBuild(): void {
		const build = this._build;
		if (!build)
			return;

		const step = build.steps.next();
		if (!step.done)
			return;

		this._build = null;
		const chunk = this._slots[build.slot];
		if (chunk && chunk.index !== build.index)
			return;

		this.place(build.slot, step.value);
		this._stale[build.slot] = build.signature !== this._signature;
	}

	// Keeps the bare chunks of the window, and those beyond it that the plants of its ends were fitted around. Nothing
	// outside them is generated until the window moves, so this runs only then.
	private forgetBareChunks(current: number, { behind, ahead, length }: ChunkWindow): void {
		this._forgottenAround = current;
		const seen = chunksSeen(length);
		for (const index of this._bareChunks.keys()) {
			if (index < current - behind - seen || index > current + ahead + seen)
				this._bareChunks.delete(index);
		}
	}

	private place(slot: number, chunk: ForestChunk | null): void {
		this._slots[slot] = chunk;
		this._versions[slot] = ++this._generation;
		this._stale[slot] = false;
	}

	private refreshConfig(config: ForestConfig): void {
		if (config === this._source)
			return;

		this._source = config;
		const signature = forestSignature(config);
		if (signature === this._signature)
			return;

		this._signature = signature;
		this._bareChunks = new Map();
		this._forgottenAround = Number.NaN;
		const windowSignature = JSON.stringify(config.chunks);
		if (this._window && windowSignature === this._windowSignature) {
			this._stale.fill(true);
			return;
		}

		this._windowSignature = windowSignature;
		this._window = new ChunkWindow(config.chunks);
		this._build = null;
		this._slots = Array.from({ length: this._window.slotCount }, () => null);
		this._versions = Array.from({ length: this._window.slotCount }, () => -1);
		this._stale = Array.from({ length: this._window.slotCount }, () => false);
	}
}
