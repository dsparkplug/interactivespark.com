import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { D1Database, D1PreparedStatement, D1Value } from "../db/d1";

const migrations = path.resolve(import.meta.dirname, "../../migrations");

class SqliteStatement implements D1PreparedStatement {
	private readonly _db: DatabaseSync;
	private readonly _query: string;
	private readonly _values: D1Value[];

	constructor(db: DatabaseSync, query: string, values: D1Value[] = []) {
		this._db = db;
		this._query = query;
		this._values = values;
	}

	bind = (...values: D1Value[]): D1PreparedStatement => new SqliteStatement(this._db, this._query, values);

	first = <T>(): Promise<T | null> => Promise.resolve((this._db.prepare(this._query).get(...this._values) as T | undefined) ?? null);

	all = <T>(): Promise<{ results: T[] }> => Promise.resolve({ results: this._db.prepare(this._query).all(...this._values) as T[] });

	run = (): Promise<unknown> => Promise.resolve(this.runNow());

	runNow(): unknown {
		return this._db.prepare(this._query).run(...this._values);
	}
}

// Runs the real migrations, in order, and queries against Node's built-in SQLite, which is the engine D1 is built on.
export function createSqliteD1(): D1Database & { close: () => void } {
	const db = new DatabaseSync(":memory:");
	for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql")).sort())
		db.exec(readFileSync(path.join(migrations, file), "utf8"));
	return {
		prepare: (query) => new SqliteStatement(db, query),
		batch: (statements) => {
			db.exec("BEGIN");
			try {
				const results = statements.map((statement) => (statement as SqliteStatement).runNow());
				db.exec("COMMIT");
				return Promise.resolve(results);
			} catch (error) {
				db.exec("ROLLBACK");
				return Promise.reject(error instanceof Error ? error : new Error(String(error)));
			}
		},
		close: () => db.close(),
	};
}
