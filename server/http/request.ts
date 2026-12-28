import type { ZodType } from "zod";
import { siteUrl } from "../../src/content/pageMeta";
import { isLocalHostname } from "../../src/url/localHostname";

const decoder = new TextDecoder();
const countryCode = /^[A-Z0-9]{2}$/;
export const siteHostname = new URL(siteUrl).hostname;

export function isLocal(request: Request): boolean {
	return isLocalHostname(new URL(request.url).hostname);
}

// Requests count only when sent to the site's own domain, or to `wrangler pages dev` on localhost. The project's
// pages.dev addresses answer too, but the rate limiting rule on the domain does not cover them.
export function sentToSite(request: Request): boolean {
	return new URL(request.url).hostname === siteHostname || isLocal(request);
}

// A request from the site's own page carries its Origin, and Fetch Metadata where the browser sends it.
export function fromOwnPage(request: Request): boolean {
	const origin = request.headers.get("Origin");
	if (origin !== null)
		return origin === new URL(request.url).origin;
	return request.headers.get("Sec-Fetch-Site") === "same-origin";
}

// The context Cloudflare passes to a Pages Function. The request also says which country it came from.
export interface FunctionContext<Env> {
	request: Request & { cf?: { country?: unknown } };
	env: Env;
	waitUntil: (task: Promise<unknown>) => void;
}

export function requestCountry(request: FunctionContext<unknown>["request"]): string | null {
	const country = request.cf?.country;
	return typeof country === "string" ? country : null;
}

export function storedCountry(country: string | null): string | null {
	return country !== null && countryCode.test(country) ? country : null;
}

// Null for a body that is not JSON or does not match the schema.
export function parseJson<T>(schema: ZodType<T>, body: string): T | null {
	try {
		const result = schema.safeParse(JSON.parse(body));
		return result.success ? result.data : null;
	} catch {
		return null;
	}
}

export function declaredTooLarge(request: Request, limit: number): boolean {
	return Number(request.headers.get("Content-Length") ?? 0) > limit;
}

// Reads at most the limit, so a body without a Content-Length header, which HTTP/2 allows, is never buffered whole.
// Returns null for a body over the limit.
export async function readBody(request: Request, limit: number): Promise<string | null> {
	const reader = request.body?.getReader();
	if (!reader)
		return "";

	const chunks: Uint8Array[] = [];
	let size = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done)
			break;

		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return decoder.decode(bytes);
}
