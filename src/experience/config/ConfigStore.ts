import { createStore, type StoreApi } from "zustand/vanilla";
import type { QualityLevel } from "../types/QualityLevel";
import { deepMerge } from "./deepMerge";
import presets from "./presets.json";
import { type ConfigIssue, ConfigLayerId, type ConfigLayers, resolveConfig } from "./resolveConfig";
import type { ExperienceConfig, QualitySettings } from "./schema";

type TextureSize = QualitySettings["textureSize"];

export interface ConfigState {
	config: ExperienceConfig;
	qualityLevel: QualityLevel;
}

interface ConfigStoreOptions {
	defaults: unknown;
	quality: QualityLevel;
	reducedMotion: boolean;
	comfort?: unknown;
	developer?: unknown;
	onIssues?: (issues: ConfigIssue[]) => void;
	// Issues an earlier store for the same visit has already reported, so a restart does not report them again.
	reported?: Iterable<string>;
	// The texture size the visit has loaded, when an earlier store for it chose one.
	textureSize?: TextureSize;
}

// Owns the layer stack for one mounted experience. Frame-loop code reads `current` by reference every frame;
// React components subscribe to `api` through useConfigSelector.
export class ConfigStore {
	private readonly _layers: ConfigLayers;
	private readonly _onIssues: ((issues: ConfigIssue[]) => void) | undefined;
	private readonly _reported: Set<string>;
	private _reducedMotion: boolean;
	private _qualityLevel: QualityLevel;
	private _textureSize: TextureSize | null;
	readonly api: StoreApi<ConfigState>;

	// The texture size is fixed for the visit, because a quality step never reloads textures. So the quality layer
	// gives the loaded size in place of its preset's, and only a developer override changes it.
	constructor(options: ConfigStoreOptions) {
		this._onIssues = options.onIssues;
		this._reported = new Set(options.reported);
		this._reducedMotion = options.reducedMotion;
		this._qualityLevel = options.quality;
		this._textureSize = options.textureSize ?? null;
		this._layers = {
			[ConfigLayerId.Defaults]: options.defaults,
			[ConfigLayerId.Quality]: this.qualityPreset(options.quality),
			[ConfigLayerId.ReducedMotion]: options.reducedMotion ? presets.reducedMotion : undefined,
			[ConfigLayerId.Comfort]: options.comfort,
			[ConfigLayerId.Developer]: options.developer,
		};
		this.api = createStore<ConfigState>()(() => this.resolve());
		this._textureSize ??= this.current.quality.textureSize;
	}

	get current(): ExperienceConfig {
		return this.api.getState().config;
	}

	get reported(): ReadonlySet<string> {
		return this._reported;
	}

	// Whether the reduced-motion layer is applied.
	get reducedMotion(): boolean {
		return this._reducedMotion;
	}

	// Which quality preset is applied.
	get qualityLevel(): QualityLevel {
		return this._qualityLevel;
	}

	getLayer(id: ConfigLayerId): unknown {
		return this._layers[id];
	}

	setLayer(id: ConfigLayerId, values: unknown): void {
		if (this._layers[id] === values)
			return;

		this._layers[id] = values;
		this.api.setState(this.resolve(), true);
	}

	// Forgets the issues reported for one setting of a layer, so a later edit that the resolver rejects is reported
	// again rather than only the first time.
	forgetReported(id: ConfigLayerId, path: string): void {
		const prefix = `${id}
${path}
`;
		for (const key of this._reported) {
			if (key.startsWith(prefix))
				this._reported.delete(key);
		}
	}

	setQuality(level: QualityLevel): void {
		this._qualityLevel = level;
		this.setLayer(ConfigLayerId.Quality, this.qualityPreset(level));
	}

	setReducedMotion(reducedMotion: boolean): void {
		this._reducedMotion = reducedMotion;
		this.setLayer(ConfigLayerId.ReducedMotion, reducedMotion ? presets.reducedMotion : undefined);
	}

	private qualityPreset(level: QualityLevel): unknown {
		const preset = presets.quality[level];
		if (this._textureSize === null)
			return preset;
		return deepMerge(preset, { quality: { textureSize: this._textureSize } });
	}

	private resolve(): ConfigState {
		const { config, issues } = resolveConfig(this._layers);
		const fresh = issues.filter((issue) => {
			const key = `${issue.layer}\n${issue.path}\n${issue.message}`;
			if (this._reported.has(key))
				return false;

			this._reported.add(key);
			return true;
		});
		if (fresh.length > 0)
			this._onIssues?.(fresh);

		return { config, qualityLevel: this._qualityLevel };
	}
}
