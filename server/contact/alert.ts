import { contactLimits } from "../../src/contact/contactLimits";
import { AlertState, ContactSetting } from "../../src/types/Contact";
import type { D1Database } from "../db/d1";
import { DailyMetaKey, dailyMetaKey, reserveCount, utcDay } from "../db/metaKeys";

export interface AlertConfig {
	url: string;
	secret: string;
}

export interface StoredMessage {
	at: string;
	country: string | null;
	replyTo: string | null;
	message: string;
}

// The Apps Script web app answers a POST with a redirect to the script's output, which fetch follows. The script
// answers "sent" only once it has emailed the message.
const sentReply = "sent";

export async function alertsOn(db: D1Database): Promise<boolean> {
	const row = await db.prepare("SELECT value FROM contact_settings WHERE key = ?").bind(ContactSetting.Alerts).first<{ value: string }>();
	return row?.value === AlertState.On;
}

async function sendAlert(config: AlertConfig, message: StoredMessage, fetcher: typeof fetch): Promise<void> {
	const response = await fetcher(config.url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ secret: config.secret, ...message }),
	});
	const reply = response.ok ? (await response.text()).trim() : `status ${response.status}`;
	if (reply !== sentReply)
		throw new Error(`The alert script answered ${reply.slice(0, 100)}.`);
}

// Never throws, because the message is already stored and a lost alert must not disturb the visitor.
export async function alertIfWanted(
	db: D1Database,
	config: AlertConfig | null,
	message: StoredMessage,
	now: number,
	fetcher: typeof fetch = fetch,
): Promise<void> {
	if (config === null)
		return;

	try {
		if (!await alertsOn(db))
			return;

		const key = dailyMetaKey(DailyMetaKey.ContactAlerts, utcDay(now));
		if (await reserveCount(db, key, 1, contactLimits.alertsPerDay) === null) {
			console.warn(`Contact alerts reached the daily limit of ${contactLimits.alertsPerDay}. Messages are still stored.`);
			return;
		}
		await sendAlert(config, message, fetcher);
	} catch (error) {
		console.error("Could not send the contact alert.", error);
	}
}
