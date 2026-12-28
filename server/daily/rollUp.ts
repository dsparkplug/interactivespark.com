import { millisecondsPerDay } from "../../src/analytics/analyticsLimits";
import { rollUpEventsBefore } from "../analytics/rollup";
import { forgetContactBefore } from "../contact/retention";
import type { D1Database } from "../db/d1";
import { rolledUpKey, utcDay } from "../db/metaKeys";

const retentionDays = 365;

// Runs each feature's daily clean-up in one batch: analytics folds old events and visitor hashes into totals, and
// contact forgets earlier days' counters and old read messages. It runs at most once per UTC day, and the batch is
// one transaction, so a failure leaves nothing half done. The marker only moves forward, because a late roll-up
// moving it back would reopen a closed day.
export async function rollUpIfDue(db: D1Database, now: number): Promise<boolean> {
	const today = utcDay(now);
	const last = await db.prepare("SELECT value FROM meta WHERE key = ?").bind(rolledUpKey).first<{ value: string }>();
	if (last !== null && last.value >= today)
		return false;

	const cutoff = utcDay(now - retentionDays * millisecondsPerDay);
	await db.batch([
		...rollUpEventsBefore(db, today, cutoff),
		...forgetContactBefore(db, today, cutoff),
		db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value WHERE excluded.value > value")
			.bind(rolledUpKey, today),
	]);
	return true;
}

// The roll-up runs after the visitor's request has been answered, so a failure is only logged.
export function rollUpInBackground(db: D1Database, now: number): Promise<void> {
	return rollUpIfDue(db, now).then(
		() => undefined,
		(error: unknown) => console.error("Could not run the daily roll-up.", error),
	);
}
