import { handleEvents } from "../../server/analytics/handleEvents";
import { rollUpInBackground } from "../../server/daily/rollUp";
import type { D1Database } from "../../server/db/d1";
import { type FunctionContext, requestCountry } from "../../server/http/request";

export async function onRequestPost(context: FunctionContext<{ DB: D1Database }>): Promise<Response> {
	const db = context.env.DB;
	return handleEvents(context.request, requestCountry(context.request), db, (now) => context.waitUntil(rollUpInBackground(db, now)));
}
