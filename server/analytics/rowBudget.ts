import type { D1Database } from "../db/d1";
import { DailyMetaKey, dailyMetaKey, reserveCount } from "../db/metaKeys";

// Each stored event writes three rows, one to `events` and one to each of its two indexes, so the budget keeps a
// day's writes well under D1's free 100,000 even on the day the roll-up deletes a year-old day that was full.
export const dailyRowBudget = 4_000;

// A counter in `meta` costs one row per request, where counting today's events would read every one of them. Returns
// the new count, or null once the budget is used.
export function reserveStoredRows(db: D1Database, day: string, rows: number): Promise<number | null> {
	return reserveCount(db, dailyMetaKey(DailyMetaKey.StoredRows, day), rows, dailyRowBudget);
}
