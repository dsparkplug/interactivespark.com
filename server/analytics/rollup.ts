import type { D1Database, D1PreparedStatement } from "../db/d1";
import { DailyMetaKey, forgetMetaBefore } from "../db/metaKeys";
import { rollUpVisitorsBefore } from "./visitors";

// Run by the daily roll-up. Folds raw events from before the cutoff into one row per day and combination of values,
// then deletes them, forgets earlier days' stored row counts, and replaces earlier days' visitor hashes with counts.
export function rollUpEventsBefore(db: D1Database, today: string, cutoff: string): D1PreparedStatement[] {
	return [
		db.prepare(`INSERT INTO daily_totals (day, name, item, label, detail, renderer, quality, reduced_motion, country, events, value_sum, count_sum)
			SELECT day, name, item, label, detail, renderer, quality, reduced_motion, country, COUNT(*), SUM(value), SUM(count)
			FROM events WHERE day < ?
			GROUP BY day, name, item, label, detail, renderer, quality, reduced_motion, country`).bind(cutoff),
		db.prepare("DELETE FROM events WHERE day < ?").bind(cutoff),
		forgetMetaBefore(db, DailyMetaKey.StoredRows, today),
		...rollUpVisitorsBefore(db, today),
	];
}
