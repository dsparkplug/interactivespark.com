function hashString(text: string): number {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return hash >>> 0;
}

const hashStart = 0x9e3779b9;
// Dividing a 32-bit unsigned value by 2^32 gives a fraction from 0 up to, but not including, 1.
const uint32Range = 2 ** 32;

function mixHash(hash: number, value: number): number {
	hash ^= Math.imul(value | 0, 0x85ebca6b);
	hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
	return hash ^ (hash >>> 16);
}

export function hashSeed(...values: number[]): number {
	let hash = hashStart;
	for (const value of values)
		hash = mixHash(hash, value);
	return hash >>> 0;
}

// The same as hashSeed for exactly three values. Terrain noise and the trail profile hash on every sample, and
// JavaScriptCore runs a rest parameter several times more slowly than fixed arguments.
export function hash3(seed: number, a: number, b: number): number {
	return mixHash(mixHash(mixHash(hashStart, seed), a), b) >>> 0;
}

export function unitFromHash(hash: number): number {
	return hash / uint32Range;
}

// A seed for a cosmetic generator, independent of every other seed derived from the same one, as fork gives a stream.
export function subSeed(seed: number, label: string): number {
	return hashSeed(seed, hashString(label));
}

export function randomSeed(): number {
	return Math.floor(Math.random() * uint32Range);
}

// Mulberry32: tiny, fast and good enough for procedural layout.
export class SeededRandom {
	private _state: number;
	readonly seed: number;

	constructor(seed: number) {
		this.seed = seed >>> 0;
		this._state = this.seed;
	}

	next(): number {
		this._state = (this._state + 0x6d2b79f5) >>> 0;
		let t = this._state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return unitFromHash((t ^ (t >>> 14)) >>> 0);
	}

	range(min: number, max: number): number {
		return min + (max - min) * this.next();
	}

	// A value in the range that gathers towards its minimum as bias rises. A bias of 0 is the same as range.
	towardsMin(min: number, max: number, bias: number): number {
		return min + (max - min) * Math.pow(this.next(), 1 + bias * 2);
	}

	int(min: number, maxInclusive: number): number {
		return Math.floor(this.range(min, maxInclusive + 1));
	}

	// A whole-number seed for another generator.
	nextSeed(): number {
		return Math.floor(this.next() * uint32Range);
	}

	chance(probability: number): boolean {
		return this.next() < probability;
	}

	pick<T>(items: readonly T[]): T {
		const item = items[Math.floor(this.next() * items.length)];
		if (item === undefined)
			throw new RangeError("Cannot pick from an empty list.");

		return item;
	}

	// An independent stream per subsystem, so changing one generator does not reshuffle another.
	fork(label: string): SeededRandom {
		return new SeededRandom(subSeed(this.seed, label));
	}
}
