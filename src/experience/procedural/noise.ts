import { lerp } from "../shared/math";
import { hash3, unitFromHash } from "./seededRandom";

export type Noise1D = (x: number) => number;
export type Noise2D = (x: number, y: number) => number;

function fade(t: number): number {
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function lattice(seed: number, x: number, y = 0): number {
	return unitFromHash(hash3(seed, x, y)) * 2 - 1;
}

// Value noise in the range -1..1, smooth and deterministic for a given seed.
export function createNoise1D(seed: number): Noise1D {
	return (x) => {
		const x0 = Math.floor(x);
		return lerp(lattice(seed, x0), lattice(seed, x0 + 1), fade(x - x0));
	};
}

export function createNoise2D(seed: number): Noise2D {
	return (x, y) => {
		const x0 = Math.floor(x);
		const y0 = Math.floor(y);
		const tx = fade(x - x0);
		const ty = fade(y - y0);
		const bottom = lerp(lattice(seed, x0, y0), lattice(seed, x0 + 1, y0), tx);
		const top = lerp(lattice(seed, x0, y0 + 1), lattice(seed, x0 + 1, y0 + 1), tx);
		return lerp(bottom, top, ty);
	};
}

export function fbm1D(noise: Noise1D, x: number, octaves: number, lacunarity = 2, gain = 0.5): number {
	let sum = 0;
	let amplitude = 1;
	let frequency = 1;
	let total = 0;
	for (let i = 0; i < octaves; i++) {
		sum += noise(x * frequency + i * 17.31) * amplitude;
		total += amplitude;
		amplitude *= gain;
		frequency *= lacunarity;
	}
	return total > 0 ? sum / total : 0;
}

export function fbm2D(noise: Noise2D, x: number, y: number, octaves: number, lacunarity = 2, gain = 0.5): number {
	let sum = 0;
	let amplitude = 1;
	let frequency = 1;
	let total = 0;
	for (let i = 0; i < octaves; i++) {
		sum += noise(x * frequency + i * 17.31, y * frequency - i * 9.17) * amplitude;
		total += amplitude;
		amplitude *= gain;
		frequency *= lacunarity;
	}
	return total > 0 ? sum / total : 0;
}
