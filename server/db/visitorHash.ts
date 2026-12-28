import type { D1Database } from "./d1";
import { DailyMetaKey, dailyMetaKey, rolledUpKey } from "./metaKeys";

// A batch that reaches the database after midnight UTC, once the roll-up has closed its day, would otherwise make that
// day a new salt and count its visitor a second time.
export const dayIsOpen = "NOT EXISTS (SELECT 1 FROM meta WHERE key = ? AND value > ?)";
const hashBytes = 16;

function hex(bytes: Uint8Array): string {
	return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Requests that arrive together all get the salt stored by whichever wrote it first. Null once the day is closed.
export async function saltFor(db: D1Database, day: string): Promise<string | null> {
	const fresh = hex(crypto.getRandomValues(new Uint8Array(hashBytes)));
	const row = await db.prepare(`INSERT INTO meta (key, value) SELECT ?, ? WHERE ${dayIsOpen}
		ON CONFLICT (key) DO UPDATE SET value = value
		RETURNING value`).bind(dailyMetaKey(DailyMetaKey.VisitorSalt, day), fresh, rolledUpKey, day).first<{ value: string }>();
	return row?.value ?? null;
}

export async function visitorHash(salt: string, address: string, agent: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}\n${address}\n${agent}`));
	return hex(new Uint8Array(digest, 0, hashBytes));
}
