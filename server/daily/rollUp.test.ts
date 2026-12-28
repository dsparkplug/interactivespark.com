import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reserveStoredRows } from "../analytics/rowBudget";
import { DailyMetaKey, dailyMetaKey, reserveCount, rolledUpKey } from "../db/metaKeys";
import { createSqliteD1 } from "../test/sqliteD1";
import { rollUpIfDue } from "./rollUp";

const now = Date.UTC(2026, 9, 7, 12, 0, 0);

describe("rollUpIfDue", () => {
	let db: ReturnType<typeof createSqliteD1>;

	const insert = (day: string, item: string, value: number): Promise<unknown> =>
		db.prepare("INSERT INTO events (day, at, name, renderer, quality, reduced_motion, country, item, label, detail, value) VALUES (?, ?, 'tune-listened', 'webgl', 'medium', 0, 'AU', ?, ?, 'file', ?)")
			.bind(day, `${day}T00:00:00.000Z`, item, `Label ${item}`, value)
			.run();
	const rolledUpOn = async (): Promise<string | undefined> =>
		(await db.prepare("SELECT value FROM meta WHERE key = ?").bind(rolledUpKey).first<{ value: string }>())?.value;
	const storedRows = async (day: string): Promise<number> =>
		Number((await db.prepare("SELECT value FROM meta WHERE key = ?").bind(dailyMetaKey(DailyMetaKey.StoredRows, day)).first<{ value: string }>())?.value ?? 0);
	const tuneTotals = (): Promise<{ results: unknown[] }> =>
		db.prepare("SELECT item, SUM(events) AS plays, SUM(value_sum) AS seconds FROM totals WHERE name = 'tune-listened' GROUP BY item ORDER BY item").all();

	beforeEach(() => {
		db = createSqliteD1();
	});

	afterEach(() => {
		db.close();
	});

	it("folds events older than a year into daily totals and deletes them", async () => {
		await insert("2025-01-02", "night-ride", 60);
		await insert("2025-01-02", "night-ride", 40);
		await insert("2026-10-01", "night-ride", 30);

		await rollUpIfDue(db, now);

		expect((await db.prepare("SELECT day FROM events").all()).results).toEqual([{ day: "2026-10-01" }]);
		expect(await db.prepare("SELECT day, item, label, events, value_sum FROM daily_totals").first()).toEqual({
			day: "2025-01-02",
			item: "night-ride",
			label: "Label night-ride",
			events: 2,
			value_sum: 100,
		});
	});

	it("leaves the totals over all time unchanged", async () => {
		await insert("2025-01-02", "night-ride", 60);
		await insert("2025-03-04", "moonlit-trees", 45);
		await insert("2026-10-01", "night-ride", 30);
		const before = await tuneTotals();

		await rollUpIfDue(db, now);

		expect(await tuneTotals()).toEqual(before);
	});

	it("keeps the label sent with most of a tune's plays separate from a forged one", async () => {
		for (let i = 0; i < 3; i++)
			await insert("2025-01-02", "night-ride", 60);
		await db.prepare("INSERT INTO events (day, at, name, item, label, detail, value) VALUES ('2025-01-02', 'x', 'tune-listened', 'night-ride', 'zzz forged', 'file', 1)").run();

		await rollUpIfDue(db, now);

		const labels = await db
			.prepare("SELECT label, SUM(events) AS plays FROM totals WHERE item = 'night-ride' GROUP BY label ORDER BY plays DESC")
			.all();
		expect(labels.results).toEqual([{ label: "Label night-ride", plays: 3 }, { label: "zzz forged", plays: 1 }]);
	});

	it("forgets the stored row counts of earlier days and keeps today's", async () => {
		await reserveStoredRows(db, "2026-10-06", 300);
		await reserveStoredRows(db, "2026-10-07", 20);

		await rollUpIfDue(db, now);

		expect([await storedRows("2026-10-06"), await storedRows("2026-10-07")]).toEqual([0, 20]);
	});

	it("deletes read contact messages older than a year and forgets earlier days' contact counters", async () => {
		const addMessage = (at: string, read: number): Promise<unknown> =>
			db.prepare("INSERT INTO contact_messages (at, message, read) VALUES (?, 'Hello there', ?)").bind(at, read).run();
		await addMessage("2025-10-01T00:00:00.000Z", 1);
		await addMessage("2025-10-02T00:00:00.000Z", 0);
		await addMessage("2026-10-01T00:00:00.000Z", 1);
		await reserveCount(db, `${dailyMetaKey(DailyMetaKey.ContactSender, "2026-10-06")}:abc`, 1, 3);
		await reserveCount(db, `${dailyMetaKey(DailyMetaKey.ContactSender, "2026-10-07")}:abc`, 1, 3);

		await rollUpIfDue(db, now);

		expect((await db.prepare("SELECT at FROM contact_messages ORDER BY id").all()).results)
			.toEqual([{ at: "2025-10-02T00:00:00.000Z" }, { at: "2026-10-01T00:00:00.000Z" }]);
		expect((await db.prepare("SELECT key FROM meta WHERE key LIKE 'contact-%'").all()).results)
			.toEqual([{ key: "contact-sender:2026-10-07:abc" }]);
	});

	it("runs only once per UTC day", async () => {
		await rollUpIfDue(db, now);

		expect(await rollUpIfDue(db, now + 3_600_000)).toBe(false);
		expect(await rollUpIfDue(db, now + 86_400_000)).toBe(true);
	});

	it("does not run for a day earlier than the last roll-up", async () => {
		await rollUpIfDue(db, now + 86_400_000);

		expect(await rollUpIfDue(db, now)).toBe(false);
		expect(await rolledUpOn()).toBe("2026-10-08");
	});

	it("keeps the later day when a late roll-up read the marker before the later one wrote it", async () => {
		await Promise.all([rollUpIfDue(db, now + 86_400_000), rollUpIfDue(db, now)]);

		expect(await rolledUpOn()).toBe("2026-10-08");
	});
});
