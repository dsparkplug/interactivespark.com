// The parts of Cloudflare's D1 binding that the Pages Functions use, declared here rather than pulling in the whole
// Workers type package.
export type D1Value = string | number | null;

export interface D1PreparedStatement {
	bind: (...values: D1Value[]) => D1PreparedStatement;
	first: <T>() => Promise<T | null>;
	all: <T>() => Promise<{ results: T[] }>;
	run: () => Promise<unknown>;
}

export interface D1Database {
	prepare: (query: string) => D1PreparedStatement;
	batch: (statements: D1PreparedStatement[]) => Promise<unknown[]>;
}
