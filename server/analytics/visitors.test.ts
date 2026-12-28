import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rollUpIfDue } from "../daily/rollUp";
import { DailyMetaKey, dailyMetaKey } from "../db/metaKeys";
import { visitorHash } from "../db/visitorHash";
import { createSqliteD1 } from "../test/sqliteD1";
import { recordVisitor } from "./visitors";

const browser = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0";
const now = Date.UTC(2026, 9, 8, 12, 0, 0);

describe("visitors", () => {
	let db: ReturnType<typeof createSqliteD1>;

	const visitorRows = async (): Promise<Record<string, unknown>[]> =>
		(await db.prepare("SELECT * FROM visitors ORDER BY day, hash").all<Record<string, unknown>>()).results;
	const salt = async (day: string): Promise<string | undefined> =>
		(await db.prepare("SELECT value FROM meta WHERE key = ?").bind(dailyMetaKey(DailyMetaKey.VisitorSalt, day)).first<{ value: string }>())?.value;
	const saltKeys = async (): Promise<string[]> =>
		(await db.prepare("SELECT key FROM meta WHERE key LIKE 'visitor-salt:%' ORDER BY key").all<{ key: string }>()).results.map((row) => row.key);
	const totals = async (): Promise<unknown[]> =>
		(await db.prepare("SELECT day, country, SUM(visitors) AS visitors FROM visitor_totals GROUP BY day, country ORDER BY day, country").all()).results;

	beforeEach(() => {
		db = createSqliteD1();
	});

	afterEach(() => {
		db.close();
	});

	it("counts a visitor once however many times they send events in a day", async () => {
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");

		expect(await visitorRows()).toHaveLength(1);
	});

	it("counts different addresses and different browsers as different visitors", async () => {
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");
		await recordVisitor(db, "2026-10-08", "203.0.113.6", browser, "AU");
		await recordVisitor(db, "2026-10-08", "203.0.113.5", "Mozilla/5.0 (iPhone) Safari/605.1", "AU");

		expect(await visitorRows()).toHaveLength(3);
	});

	it("stores neither the address nor the browser", async () => {
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");

		const [row] = await visitorRows();
		expect(Object.keys(row ?? {}).sort()).toEqual(["country", "day", "hash"]);
		expect(JSON.stringify(row)).not.toContain("203.0.113.5");
		expect(JSON.stringify(row)).not.toContain("Chrome");
	});

	it("gives the same visitor a different hash with another day's salt", async () => {
		expect(await visitorHash("salt-one", "203.0.113.5", browser)).not.toBe(await visitorHash("salt-two", "203.0.113.5", browser));
	});

	it("makes a new random salt each day, so one visitor's hashes on two days differ", async () => {
		await recordVisitor(db, "2026-10-07", "203.0.113.5", browser, "AU");
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");

		const [first, second] = await visitorRows();
		expect(await salt("2026-10-07")).toMatch(/^[0-9a-f]{32}$/);
		expect(await salt("2026-10-08")).toMatch(/^[0-9a-f]{32}$/);
		expect(await salt("2026-10-07")).not.toBe(await salt("2026-10-08"));
		expect(first?.["hash"]).not.toBe(second?.["hash"]);
	});

	it("keeps the first salt made for a day", async () => {
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");
		const first = await salt("2026-10-08");

		await recordVisitor(db, "2026-10-08", "203.0.113.6", browser, "AU");

		expect(await salt("2026-10-08")).toBe(first);
	});

	it("replaces earlier days' hashes with a count per country and deletes their salts", async () => {
		await recordVisitor(db, "2026-10-07", "203.0.113.5", browser, "AU");
		await recordVisitor(db, "2026-10-07", "203.0.113.6", browser, "AU");
		await recordVisitor(db, "2026-10-07", "198.51.100.1", browser, "DE");
		await recordVisitor(db, "2026-10-08", "203.0.113.5", browser, "AU");

		await rollUpIfDue(db, now);

		expect((await visitorRows()).map((row) => row["day"])).toEqual(["2026-10-08"]);
		expect(await saltKeys()).toEqual([dailyMetaKey(DailyMetaKey.VisitorSalt, "2026-10-08")]);
		expect(await totals()).toEqual([
			{ day: "2026-10-07", country: "AU", visitors: 2 },
			{ day: "2026-10-07", country: "DE", visitors: 1 },
			{ day: "2026-10-08", country: "AU", visitors: 1 },
		]);
	});

	it("deletes every earlier day's salt when the roll-up runs days late", async () => {
		await recordVisitor(db, "2026-10-05", "203.0.113.5", browser, "AU");
		await recordVisitor(db, "2026-10-06", "203.0.113.5", browser, "AU");

		await rollUpIfDue(db, now);

		expect(await saltKeys()).toEqual([]);
		expect(await visitorRows()).toEqual([]);
	});

	it("does not count a visitor whose batch arrives after their day was rolled up", async () => {
		await recordVisitor(db, "2026-10-07", "203.0.113.5", browser, "AU");
		await rollUpIfDue(db, now);

		await recordVisitor(db, "2026-10-07", "203.0.113.6", browser, "AU");

		expect(await saltKeys()).toEqual([]);
		expect(await visitorRows()).toEqual([]);
		expect(await totals()).toEqual([{ day: "2026-10-07", country: "AU", visitors: 1 }]);
	});

	it("does not count a visitor twice when a roll-up from before midnight runs after the next day's", async () => {
		await recordVisitor(db, "2026-10-07", "203.0.113.5", browser, "AU");
		await Promise.all([rollUpIfDue(db, now), rollUpIfDue(db, now - 86_400_000)]);

		await recordVisitor(db, "2026-10-07", "203.0.113.5", browser, "AU");
		await rollUpIfDue(db, now + 86_400_000);

		expect(await totals()).toEqual([{ day: "2026-10-07", country: "AU", visitors: 1 }]);
	});
});
