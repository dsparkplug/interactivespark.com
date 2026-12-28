import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqliteD1 } from "../test/sqliteD1";
import { DailyMetaKey, dailyMetaKey, forgetMetaBefore, rolledUpKey, utcDay } from "./metaKeys";

describe("forgetMetaBefore", () => {
	let db: ReturnType<typeof createSqliteD1>;

	const keys = async (): Promise<string[]> =>
		(await db.prepare("SELECT key FROM meta ORDER BY key").all<{ key: string }>()).results.map((row) => row.key);

	beforeEach(() => {
		db = createSqliteD1();
	});

	afterEach(() => {
		db.close();
	});

	it("deletes the family's keys for earlier days and keeps the day itself, the other family and the marker", async () => {
		const stored = [
			dailyMetaKey(DailyMetaKey.StoredRows, "2026-10-06"),
			dailyMetaKey(DailyMetaKey.StoredRows, "2026-10-07"),
			dailyMetaKey(DailyMetaKey.VisitorSalt, "2026-10-06"),
			rolledUpKey,
		];
		for (const key of stored)
			await db.prepare("INSERT INTO meta (key, value) VALUES (?, '1')").bind(key).run();

		await forgetMetaBefore(db, DailyMetaKey.StoredRows, "2026-10-07").run();

		expect(await keys()).toEqual([rolledUpKey, "stored-rows:2026-10-07", "visitor-salt:2026-10-06"]);
	});
});

describe("utcDay", () => {
	it("gives the UTC date, not the local one", () => {
		expect(utcDay(Date.UTC(2026, 9, 7, 23, 59, 59))).toBe("2026-10-07");
	});
});
