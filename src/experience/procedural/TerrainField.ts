import { createNoise2D, fbm2D, type Noise2D } from "./noise";

export interface TerrainSettings {
	amplitude: number;
	scale: number;
	octaves: number;
}

export class TerrainField {
	private readonly _noise: Noise2D;
	private readonly _settings: TerrainSettings;

	constructor(seed: number, settings: TerrainSettings) {
		this._noise = createNoise2D(seed);
		this._settings = { ...settings };
	}

	heightAt(x: number, z: number): number {
		const { amplitude, scale, octaves } = this._settings;
		return fbm2D(this._noise, x * scale, z * scale, octaves) * amplitude;
	}
}
