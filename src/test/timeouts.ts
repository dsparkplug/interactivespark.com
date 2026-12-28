// For a test that coverage or a busy disk can slow past Vitest's 5-second default: one that simulates many seeds or many
// seconds, or that reads every source file.
export const slowTestTimeout = 30_000;
