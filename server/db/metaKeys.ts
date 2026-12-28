import type { D1Database, D1PreparedStatement } from "./d1";

// The UTC day the roll-up last ran. Every earlier day is closed: its events are counted and its visitor salt is gone.
export const rolledUpKey = "rolled-up-on";

// Keys held once per UTC day, each family under its own prefix.
export enum DailyMetaKey {
	StoredRows = "stored-rows:",
	VisitorSalt = "visitor-salt:",
	ContactMessages = "contact-messages:",
	ContactSender = "contact-sender:",
	ContactAlerts = "contact-alerts:",
}

export function utcDay(time: number): string {
	return new Date(time).toISOString().slice(0, 10);
}

export function dailyMetaKey(family: DailyMetaKey, day: string): string {
	return `${family}${day}`;
}

// Adds to a counter in one statement, and only while it is under the limit, so requests that arrive together cannot all
// pass a check made before any of them wrote. The first amount is always stored, whatever its size. Returns the new
// count, or null once the limit is reached.
export async function reserveCount(db: D1Database, key: string, amount: number, limit: number): Promise<number | null> {
	const row = await db.prepare(`INSERT INTO meta (key, value) VALUES (?, ?)
		ON CONFLICT (key) DO UPDATE SET value = value + excluded.value WHERE value + 0 < ?
		RETURNING value`).bind(key, amount, limit).first<{ value: string | number }>();
	return row ? Number(row.value) : null;
}

// Days are ISO dates, so a family's keys sort by day.
export function forgetMetaBefore(db: D1Database, family: DailyMetaKey, day: string): D1PreparedStatement {
	return db.prepare("DELETE FROM meta WHERE key >= ? AND key < ?").bind(family, dailyMetaKey(family, day));
}
