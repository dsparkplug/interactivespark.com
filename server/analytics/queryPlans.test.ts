import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSqliteD1 } from "../test/sqliteD1";

describe("stats query plans", () => {
	let db: ReturnType<typeof createSqliteD1>;

	const plan = async (query: string): Promise<string[]> =>
		(await db.prepare(`EXPLAIN QUERY PLAN ${query}`).all<{ detail: string }>()).results.map((step) => step.detail);

	beforeEach(() => {
		db = createSqliteD1();
	});

	afterEach(() => {
		db.close();
	});

	it("reads the totals for one event name through an index on both tables rather than scanning them", async () => {
		const steps = await plan("SELECT renderer, SUM(events) FROM totals WHERE name = 'experience-start' GROUP BY renderer");

		expect(steps).toContain("SEARCH events USING INDEX events_name_day (name=?)");
		expect(steps).toContain("SEARCH daily_totals USING INDEX daily_totals_name_day (name=?)");
	});

	it("reads the raw events for one event name through an index rather than scanning them", async () => {
		const steps = await plan("SELECT COUNT(*), AVG(value) FROM events WHERE name = 'session-end'");

		expect(steps.some((step) => step.startsWith("SCAN events"))).toBe(false);
	});
});
