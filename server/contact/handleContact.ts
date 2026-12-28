import { contactLimits } from "../../src/contact/contactLimits";
import { type ContactRequest, contactRequestSchema } from "../../src/contact/contactSchema";
import { ContactOutcome } from "../../src/types/Contact";
import type { D1Database } from "../db/d1";
import { DailyMetaKey, dailyMetaKey, reserveCount, utcDay } from "../db/metaKeys";
import { saltFor, visitorHash } from "../db/visitorHash";
import { declaredTooLarge, fromOwnPage, isLocal, parseJson, readBody, sentToSite, siteHostname, storedCountry } from "../http/request";
import { type AlertConfig, alertIfWanted, type StoredMessage } from "./alert";
import { senderAddress } from "./senderAddress";
import { passesTurnstile } from "./turnstile";

export interface ContactEnv {
	DB: D1Database;
	TURNSTILE_SECRET?: string;
	ALERT_URL?: string;
	ALERT_SECRET?: string;
}

const outcomeStatus: Record<ContactOutcome, number> = {
	[ContactOutcome.Sent]: 200,
	[ContactOutcome.Invalid]: 400,
	[ContactOutcome.Refused]: 403,
	[ContactOutcome.WrongSite]: 403,
	[ContactOutcome.TooMany]: 429,
	[ContactOutcome.Closed]: 429,
	[ContactOutcome.Unavailable]: 503,
};

// Stands in for the browser name in the visitor hash, so a sender cannot escape the limit by changing browser.
const senderAgent = "contact";

const insertMessage = "INSERT INTO contact_messages (at, country, reply_to, message) VALUES (?, ?, ?, ?)";

function respond(outcome: ContactOutcome): Response {
	return Response.json({ outcome }, { status: outcomeStatus[outcome], headers: { "Cache-Control": "no-store" } });
}

function alertConfig(env: ContactEnv): AlertConfig | null {
	if (!env.ALERT_URL || !env.ALERT_SECRET)
		return null;
	return { url: env.ALERT_URL, secret: env.ALERT_SECRET };
}

// Counted under the visitor count's daily-salted hash, so no address is stored. A request without an address, which
// Cloudflare always supplies, is left to the site-wide limit.
async function withinSenderLimit(db: D1Database, address: string | null, day: string): Promise<boolean> {
	if (address === null)
		return true;

	const salt = await saltFor(db, day);
	if (salt === null)
		return true;

	const hash = await visitorHash(salt, senderAddress(address), senderAgent);
	const key = `${dailyMetaKey(DailyMetaKey.ContactSender, day)}:${hash}`;
	return await reserveCount(db, key, 1, contactLimits.messagesPerSender) !== null;
}

async function verify(request: Request, fields: ContactRequest, secret: string, fetcher: typeof fetch): Promise<ContactOutcome | null> {
	try {
		const check = {
			token: fields.token,
			secret,
			address: request.headers.get("CF-Connecting-IP"),
			hostname: isLocal(request) ? null : siteHostname,
		};
		return await passesTurnstile(check, fetcher) ? null : ContactOutcome.Refused;
	} catch (error) {
		console.error("Turnstile could not check a contact message.", error);
		return ContactOutcome.Unavailable;
	}
}

async function siteIsFull(db: D1Database, key: string): Promise<boolean> {
	const row = await db.prepare("SELECT value FROM meta WHERE key = ?").bind(key).first<{ value: string | number }>();
	return row !== null && Number(row.value) >= contactLimits.messagesPerDay;
}

// The sender's count is reserved before the site's, so one sender's retries cannot spend the site-wide budget. The
// read first keeps attempts on a closed day from spending the sender's count. The reservation stays the real check.
async function store(db: D1Database, request: Request, message: StoredMessage, now: number): Promise<ContactOutcome> {
	const day = utcDay(now);
	const siteKey = dailyMetaKey(DailyMetaKey.ContactMessages, day);
	if (await siteIsFull(db, siteKey))
		return ContactOutcome.Closed;
	if (!await withinSenderLimit(db, request.headers.get("CF-Connecting-IP"), day))
		return ContactOutcome.TooMany;
	if (await reserveCount(db, siteKey, 1, contactLimits.messagesPerDay) === null)
		return ContactOutcome.Closed;

	await db.prepare(insertMessage).bind(message.at, message.country, message.replyTo, message.message).run();
	return ContactOutcome.Sent;
}

// The checks run cheapest first. A filled honeypot is answered as a success, so a bot learns nothing from it.
export async function handleContact(
	request: Request,
	env: ContactEnv,
	country: string | null,
	background: (task: Promise<unknown>) => void,
	now = Date.now(),
	fetcher: typeof fetch = fetch,
): Promise<Response> {
	if (!sentToSite(request) || !fromOwnPage(request))
		return respond(ContactOutcome.WrongSite);
	if (!env.TURNSTILE_SECRET) {
		console.error("The contact form needs the TURNSTILE_SECRET setting.");
		return respond(ContactOutcome.Unavailable);
	}
	if (declaredTooLarge(request, contactLimits.maxBodyBytes))
		return respond(ContactOutcome.Invalid);

	let body: string | null;
	try {
		body = await readBody(request, contactLimits.maxBodyBytes);
	} catch {
		return respond(ContactOutcome.Invalid);
	}
	const fields = body === null ? null : parseJson(contactRequestSchema, body);
	if (fields === null)
		return respond(ContactOutcome.Invalid);
	if (fields.website !== "")
		return respond(ContactOutcome.Sent);

	const refusal = await verify(request, fields, env.TURNSTILE_SECRET, fetcher);
	if (refusal !== null)
		return respond(refusal);

	const message: StoredMessage = {
		at: new Date(now).toISOString(),
		country: storedCountry(country),
		replyTo: fields.replyTo === "" ? null : fields.replyTo,
		message: fields.message,
	};
	let outcome: ContactOutcome;
	try {
		outcome = await store(env.DB, request, message, now);
	} catch (error) {
		console.error("Could not store a contact message.", error);
		return respond(ContactOutcome.Unavailable);
	}
	if (outcome === ContactOutcome.Sent)
		background(alertIfWanted(env.DB, alertConfig(env), message, now, fetcher));
	return respond(outcome);
}
