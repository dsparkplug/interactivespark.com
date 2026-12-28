import type { D1Database, D1PreparedStatement } from "../db/d1";
import { DailyMetaKey, forgetMetaBefore } from "../db/metaKeys";

// Run by the daily roll-up. Earlier days' contact counters are no longer needed, and a message Dave has read is kept
// for the same retention period as the raw events.
export function forgetContactBefore(db: D1Database, today: string, cutoff: string): D1PreparedStatement[] {
	return [
		forgetMetaBefore(db, DailyMetaKey.ContactMessages, today),
		forgetMetaBefore(db, DailyMetaKey.ContactSender, today),
		forgetMetaBefore(db, DailyMetaKey.ContactAlerts, today),
		db.prepare("DELETE FROM contact_messages WHERE read = 1 AND at < ?").bind(cutoff),
	];
}
