// Runs an attempt for each seed in turn and returns the first result, for a test about what happens once something has
// been placed or revealed. The test then does not depend on which seed happens to produce it under today's defaults,
// while the tests of how often discoveries appear still pin the rate.
export function firstSeedThat<T>(attempt: (seed: number) => T | null, seeds = 20): T {
	for (let seed = 1; seed <= seeds; seed++) {
		const result = attempt(seed);
		if (result !== null)
			return result;
	}
	throw new Error(`None of the first ${seeds} seeds gave a result.`);
}
