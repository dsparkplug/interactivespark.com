import type { D1Database, D1PreparedStatement } from "../db/d1";
import { DailyMetaKey, forgetMetaBefore, rolledUpKey } from "../db/metaKeys";
import { dayIsOpen, saltFor, visitorHash } from "../db/visitorHash";

export async function recordVisitor(db: D1Database, day: string, address: string, agent: string, country: string | null): Promise<void> {
	const salt = await saltFor(db, day);
	if (salt === null)
		return;

	const hash = await visitorHash(salt, address, agent);
	await db.prepare(`INSERT OR IGNORE INTO visitors (day, hash, country) SELECT ?, ?, ? WHERE ${dayIsOpen}`)
		.bind(day, hash, country, rolledUpKey, day).run();
}

export function rollUpVisitorsBefore(db: D1Database, day: string): D1PreparedStatement[] {
	return [
		db.prepare(`INSERT INTO daily_visitors (day, country, visitors)
			SELECT day, country, COUNT(*) FROM visitors WHERE day < ? GROUP BY day, country`).bind(day),
		db.prepare("DELETE FROM visitors WHERE day < ?").bind(day),
		forgetMetaBefore(db, DailyMetaKey.VisitorSalt, day),
	];
}
