import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contactLimits } from "../../src/contact/contactLimits";
import { AlertState, ContactOutcome, ContactSetting } from "../../src/types/Contact";
import { DailyMetaKey, dailyMetaKey, utcDay } from "../db/metaKeys";
import { createSqliteD1 } from "../test/sqliteD1";
import { type ContactEnv, handleContact } from "./handleContact";

const site = "https://interactivespark.com";
const alertUrl = "https://script.google.com/macros/s/test/exec";
const now = Date.UTC(2026, 10, 3, 9, 30, 0);
const message = "Hello from the forest. I found a wombat!";

interface Services {
	verdict?: Record<string, unknown>;
	turnstileStatus?: number;
	alertReply?: string;
}

const passingVerdict = { success: true, hostname: "interactivespark.com", action: "contact" };

function body(fields: Record<string, unknown> = {}): Record<string, unknown> {
	return { message, replyTo: "", website: "", token: "token", ...fields };
}

function request(fields: Record<string, unknown> = {}, headers: Record<string, string> = {}, address = site): Request {
	return new Request(`${address}/api/contact`, {
		method: "POST",
		body: JSON.stringify(body(fields)),
		headers: { "Origin": address, "CF-Connecting-IP": "203.0.113.7", ...headers },
	});
}

describe("handleContact", () => {
	let db: ReturnType<typeof createSqliteD1>;
	let env: ContactEnv;
	let background: Promise<unknown>[];
	let fetcher: ReturnType<typeof vi.fn<typeof fetch>>;

	const keep = (task: Promise<unknown>): void => {
		background.push(task);
	};

	function services({ verdict = passingVerdict, turnstileStatus = 200, alertReply = "sent" }: Services = {}): void {
		fetcher.mockImplementation((input) => {
			if (typeof input === "string" && input.includes("challenges.cloudflare.com"))
				return Promise.resolve(Response.json(verdict, { status: turnstileStatus }));
			return Promise.resolve(new Response(alertReply));
		});
	}

	async function send(sent: Request = request(), at = now): Promise<{ status: number; outcome: unknown }> {
		const response = await handleContact(sent, env, "AU", keep, at, fetcher);
		await Promise.all(background);
		const reply = await response.json() as { outcome: unknown };
		return { status: response.status, outcome: reply.outcome };
	}

	const stored = async (): Promise<Record<string, unknown>[]> =>
		(await db.prepare("SELECT at, country, reply_to, message, read FROM contact_messages ORDER BY id").all<Record<string, unknown>>()).results;
	async function counts(day = utcDay(now)): Promise<{ sender: number; site: number }> {
		const count = async (pattern: string): Promise<number> =>
			Number((await db.prepare("SELECT SUM(value) AS total FROM meta WHERE key LIKE ?").bind(pattern).first<{ total: number | null }>())?.total ?? 0);
		return {
			sender: await count(`${dailyMetaKey(DailyMetaKey.ContactSender, day)}:%`),
			site: await count(dailyMetaKey(DailyMetaKey.ContactMessages, day)),
		};
	}
	const alertCalls = (): unknown[][] => fetcher.mock.calls.filter(([input]) => input === alertUrl);
	const switchAlerts = (state: AlertState): Promise<unknown> =>
		db.prepare("INSERT INTO contact_settings (key, value) VALUES (?, ?)").bind(ContactSetting.Alerts, state).run();

	beforeEach(() => {
		db = createSqliteD1();
		env = { DB: db, TURNSTILE_SECRET: "secret", ALERT_URL: alertUrl, ALERT_SECRET: "alert-secret" };
		background = [];
		fetcher = vi.fn<typeof fetch>();
		services();
	});

	afterEach(() => {
		db.close();
	});

	it("stores a message from the site's own page that passes Turnstile", async () => {
		const result = await send(request({ replyTo: " visitor@example.com " }));

		expect(result).toEqual({ status: 200, outcome: ContactOutcome.Sent });
		expect(await stored()).toEqual([{ at: "2026-11-03T09:30:00.000Z", country: "AU", reply_to: "visitor@example.com", message, read: 0 }]);
	});

	it("stores no reply address when the visitor gave none", async () => {
		await send();

		expect(await stored()).toEqual([expect.objectContaining({ reply_to: null })]);
	});

	it("sends Turnstile the secret, the token and the visitor's address", async () => {
		await send();

		const [, init] = fetcher.mock.calls[0] ?? [];
		const form = init?.body as FormData;
		expect([form.get("secret"), form.get("response"), form.get("remoteip")]).toEqual(["secret", "token", "203.0.113.7"]);
	});

	it.each([
		{ case: "another site's page", sent: request({}, { Origin: "https://elsewhere.example" }) },
		{ case: "the project's pages.dev address", sent: request({}, {}, "https://interactivespark.pages.dev") },
	])("refuses a message from $case without asking Turnstile", async ({ sent }) => {
		const result = await send(sent);

		expect(result).toEqual({ status: 403, outcome: ContactOutcome.WrongSite });
		expect(fetcher).not.toHaveBeenCalled();
		expect(await stored()).toEqual([]);
	});

	it("answers a filled honeypot as a success but stores nothing", async () => {
		const result = await send(request({ website: "https://spam.example" }));

		expect(result.outcome).toBe(ContactOutcome.Sent);
		expect(fetcher).not.toHaveBeenCalled();
		expect(await stored()).toEqual([]);
	});

	it.each([
		{ case: "has an unknown field", fields: { name: "Bot" } },
		{ case: "is too short", fields: { message: "Hi" } },
		{ case: "has too many links", fields: { message: "See https://a.example, https://b.example and www.c.example" } },
		{ case: "has a terminal control character", fields: { message: `${message}\u001B[2J` } },
		{ case: "has a malformed reply address", fields: { replyTo: "not an address" } },
		{ case: "has no token", fields: { token: "" } },
	])("rejects a message that $case", async ({ fields }) => {
		const result = await send(request(fields));

		expect(result).toEqual({ status: 400, outcome: ContactOutcome.Invalid });
		expect(await stored()).toEqual([]);
	});

	it("accepts the longest message and token the schema allows, in a script of three bytes a character", async () => {
		const result = await send(request({ message: "語".repeat(contactLimits.messageMaxLength), token: "語".repeat(contactLimits.tokenMaxLength) }));

		expect(result.outcome).toBe(ContactOutcome.Sent);
	});

	it("rejects a body over the size limit", async () => {
		const result = await send(request({ message: "x".repeat(contactLimits.maxBodyBytes) }));

		expect(result.outcome).toBe(ContactOutcome.Invalid);
	});

	it.each([
		{ case: "Turnstile fails", verdict: { success: false } },
		{ case: "the token has expired or was used before", verdict: { "success": false, "error-codes": ["timeout-or-duplicate"] } },
		{ case: "the token was made for another site", verdict: { ...passingVerdict, hostname: "elsewhere.example" } },
		{ case: "the token was made for another action", verdict: { ...passingVerdict, action: "login" } },
	])("refuses the message when $case", async ({ verdict }) => {
		services({ verdict });

		const result = await send();

		expect(result).toEqual({ status: 403, outcome: ContactOutcome.Refused });
		expect(await stored()).toEqual([]);
	});

	it.each(["http://localhost:8788", "http://forest.localhost:8788"])(
		"accepts the test keys' answer on a local server at %s, which has no real hostname",
		async (address) => {
			services({ verdict: { success: true, hostname: "example.com" } });

			const result = await send(request({}, {}, address));

			expect(result.outcome).toBe(ContactOutcome.Sent);
		},
	);

	it("says the form is unavailable, rather than refused, when Turnstile cannot be reached", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		services({ turnstileStatus: 500 });

		const result = await send();

		expect(result).toEqual({ status: 503, outcome: ContactOutcome.Unavailable });
	});

	it.each(["invalid-input-secret", "internal-error"])(
		"says the form is unavailable and logs the error when Turnstile answers %s",
		async (code) => {
			const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
			services({ verdict: { "success": false, "error-codes": [code] } });

			const result = await send();

			expect(result).toEqual({ status: 503, outcome: ContactOutcome.Unavailable });
			expect(String(error.mock.calls[0]?.[1])).toContain(code);
			expect(await stored()).toEqual([]);
		},
	);

	it("stays closed until the Turnstile secret is set", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		env = { DB: db };

		const result = await send();

		expect(result.outcome).toBe(ContactOutcome.Unavailable);
		expect(fetcher).not.toHaveBeenCalled();
	});

	it("refuses a visitor's fourth message of the day, from the same address in any browser", async () => {
		for (let sent = 0; sent < contactLimits.messagesPerSender; sent++)
			await send(request({}, { "User-Agent": `Browser ${sent}` }));

		const result = await send();

		expect(result).toEqual({ status: 429, outcome: ContactOutcome.TooMany });
		expect(await stored()).toHaveLength(contactLimits.messagesPerSender);
	});

	it("counts every address in one IPv6 /64 towards one sender's limit, and another /64 apart", async () => {
		const from = (address: string): Request => request({}, { "CF-Connecting-IP": address });
		for (let sent = 1; sent <= contactLimits.messagesPerSender; sent++)
			await send(from(`2001:db8:1234:5678::${sent}`));

		const sameNetwork = await send(from("2001:db8:1234:5678:abcd:ef01:2345:6789"));
		const otherNetwork = await send(from("2001:db8:1234:5679::1"));

		expect([sameNetwork.outcome, otherNetwork.outcome]).toEqual([ContactOutcome.TooMany, ContactOutcome.Sent]);
	});

	it("counts IPv4 addresses on one network apart", async () => {
		for (let sent = 0; sent < contactLimits.messagesPerSender; sent++)
			await send();

		const result = await send(request({}, { "CF-Connecting-IP": "203.0.113.8" }));

		expect(result.outcome).toBe(ContactOutcome.Sent);
	});

	it("lets the same visitor send again the next day", async () => {
		for (let sent = 0; sent < contactLimits.messagesPerSender; sent++)
			await send();

		const result = await send(request(), now + 86_400_000);

		expect(result.outcome).toBe(ContactOutcome.Sent);
	});

	it("closes for the day once the site has stored the day's messages", async () => {
		for (let sent = 0; sent < contactLimits.messagesPerDay; sent++)
			await send(request({}, { "CF-Connecting-IP": `198.51.100.${sent}` }));

		const result = await send(request({}, { "CF-Connecting-IP": "192.0.2.1" }));

		expect(result).toEqual({ status: 429, outcome: ContactOutcome.Closed });
		expect(await stored()).toHaveLength(contactLimits.messagesPerDay);
	});

	it("says the form is unavailable and logs the error when the message cannot be stored, having spent both counts", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
		await db.prepare("DROP TABLE contact_messages").run();

		const result = await send();

		expect(result).toEqual({ status: 503, outcome: ContactOutcome.Unavailable });
		expect(error).toHaveBeenCalledWith("Could not store a contact message.", expect.any(Error));
		expect(await counts()).toEqual({ sender: 1, site: 1 });
	});

	it("keeps a visitor's count untouched while the form is closed for the day", async () => {
		for (let sent = 0; sent < contactLimits.messagesPerDay; sent++)
			await send(request({}, { "CF-Connecting-IP": `198.51.100.${sent}` }));
		const before = await counts();

		const outcomes: unknown[] = [];
		for (let attempt = 0; attempt <= contactLimits.messagesPerSender; attempt++)
			outcomes.push((await send(request({}, { "CF-Connecting-IP": "192.0.2.1" }))).outcome);

		expect(outcomes).toEqual(Array.from({ length: contactLimits.messagesPerSender + 1 }, () => ContactOutcome.Closed));
		expect(await counts()).toEqual(before);
	});

	it("emails nothing while the alerts are off", async () => {
		await send();

		expect(alertCalls()).toEqual([]);
	});

	it("sends the alert script the message, the reply address and the shared secret when alerts are on", async () => {
		await switchAlerts(AlertState.On);

		await send(request({ replyTo: "visitor@example.com" }));

		const [[, init] = []] = alertCalls() as [string, RequestInit][];
		expect(JSON.parse(init?.body as string)).toEqual({
			secret: "alert-secret",
			at: "2026-11-03T09:30:00.000Z",
			country: "AU",
			replyTo: "visitor@example.com",
			message,
		});
	});

	it("emails nothing when the alert script is not set up, even with alerts on", async () => {
		await switchAlerts(AlertState.On);
		env = { DB: db, TURNSTILE_SECRET: "secret" };

		await send();

		expect(alertCalls()).toEqual([]);
	});

	it("stops emailing after the day's alert limit but keeps storing messages", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => undefined);
		await switchAlerts(AlertState.On);

		for (let sent = 0; sent <= contactLimits.alertsPerDay; sent++)
			await send(request({}, { "CF-Connecting-IP": `198.51.100.${sent}` }));

		expect(alertCalls()).toHaveLength(contactLimits.alertsPerDay);
		expect(await stored()).toHaveLength(contactLimits.alertsPerDay + 1);
	});

	it("keeps the message and still answers sent when the alert script fails", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
		await switchAlerts(AlertState.On);
		services({ alertReply: "refused" });

		const result = await send();

		expect(result.outcome).toBe(ContactOutcome.Sent);
		expect(await stored()).toHaveLength(1);
		expect(error).toHaveBeenCalledWith("Could not send the contact alert.", expect.any(Error));
	});
});
