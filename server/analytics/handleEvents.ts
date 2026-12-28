import { analyticsLimits } from "../../src/analytics/analyticsLimits";
import { analyticsBatchSchema, type AnalyticsEvent } from "../../src/analytics/eventSchema";
import { publishedTuneLabel } from "../../src/music/tuneLabels";
import { AnalyticsEventName } from "../../src/types/Analytics";
import type { D1Database, D1Value } from "../db/d1";
import { utcDay } from "../db/metaKeys";
import { declaredTooLarge, fromOwnPage, parseJson, readBody, sentToSite, storedCountry } from "../http/request";
import { dailyRowBudget, reserveStoredRows } from "./rowBudget";
import { recordVisitor } from "./visitors";

const botAgent = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|curl|wget|python|go-http|java\//i;

const insertEvent = `INSERT INTO events (day, at, name, renderer, quality, reduced_motion, country, item, label, detail, value, count)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

function respond(status: number): Response {
	return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

const detailColumns = ["item", "label", "detail", "value", "count"] as const;

// A tune is stored under the site's own name for it, never the label the browser sent, and an id the site never
// published gets no name.
function storedLabel(event: AnalyticsEvent): string | null {
	if (event.name === AnalyticsEventName.TuneListened || event.name === AnalyticsEventName.TuneFound)
		return publishedTuneLabel(event.item) ?? null;
	return null;
}

// Typed by column, so an event field that D1 cannot store fails to compile rather than being stored as null.
type DetailFields = Partial<Record<(typeof detailColumns)[number], D1Value>>;

function details(event: AnalyticsEvent): D1Value[] {
	const fields: DetailFields = { ...event, label: storedLabel(event) };
	return detailColumns.map((column) => fields[column] ?? null);
}

function eventRow(event: AnalyticsEvent, country: string | null, now: number): D1Value[] {
	const at = now - event.ago;
	return [
		utcDay(at),
		new Date(at).toISOString(),
		event.name,
		event.renderer,
		event.quality,
		event.reducedMotion ? 1 : 0,
		storedCountry(country),
		...details(event),
	];
}

// Once today's budget is used up, a batch is dropped whole. The batch that reaches it is stored whole, so a day can end
// at most one batch over budget. The rows are reserved before the insert, so a failed insert still spends them, which
// errs towards storing too little rather than too much.
async function store(db: D1Database, events: AnalyticsEvent[], country: string | null, now: number): Promise<boolean> {
	const stored = await reserveStoredRows(db, utcDay(now), events.length);
	if (stored === null)
		return false;

	await db.batch(events.map((event) => db.prepare(insertEvent).bind(...eventRow(event, country, now))));
	if (stored >= dailyRowBudget)
		console.warn(`Analytics stored ${stored} rows today, reaching the daily budget of ${dailyRowBudget}. Events are dropped until midnight UTC.`);
	return true;
}

// Counted apart from the events, so a failure here never loses them.
async function countVisitor(request: Request, db: D1Database, agent: string, country: string | null, now: number): Promise<void> {
	const address = request.headers.get("CF-Connecting-IP");
	if (address === null)
		return;

	try {
		await recordVisitor(db, utcDay(now), address, agent, storedCountry(country));
	} catch (error) {
		console.error("Could not count the visitor.", error);
	}
}

// Every outcome a visitor's browser could be affected by answers without an error body, and a failed write is only
// logged, because a lost statistic must never disturb the page. `afterAccepted` starts the daily roll-up; the Function
// supplies it, because the roll-up also clears contact data and analytics does not import contact.
export async function handleEvents(
	request: Request,
	country: string | null,
	db: D1Database,
	afterAccepted: (now: number) => void,
	now = Date.now(),
): Promise<Response> {
	const agent = request.headers.get("User-Agent") ?? "";
	if (agent === "" || botAgent.test(agent))
		return respond(204);
	if (!sentToSite(request) || !fromOwnPage(request))
		return respond(403);
	if (declaredTooLarge(request, analyticsLimits.maxBodyBytes))
		return respond(413);

	let body: string | null;
	try {
		body = await readBody(request, analyticsLimits.maxBodyBytes);
	} catch {
		// The visitor's browser gave up on the request part way through the body.
		return respond(400);
	}
	if (body === null)
		return respond(413);

	const events = parseJson(analyticsBatchSchema, body)?.events;
	if (!events)
		return respond(400);

	let stored: boolean;
	try {
		stored = await store(db, events, country, now);
	} catch (error) {
		console.error("Could not record analytics events.", error);
		return respond(204);
	}
	if (stored)
		await countVisitor(request, db, agent, country, now);

	afterAccepted(now);
	return respond(204);
}
