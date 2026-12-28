import { z } from "zod";
import { turnstileAction } from "../../src/contact/contactLimits";

const verifyUrl = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

const verdictSchema = z.object({
	"success": z.boolean(),
	"hostname": z.string().optional(),
	"action": z.string().optional(),
	"error-codes": z.array(z.string()).default([]),
});

// The only failures that are the visitor's token. Any other code means the secret or Turnstile itself is at fault.
const tokenErrors = new Set(["missing-input-response", "invalid-input-response", "timeout-or-duplicate"]);

export interface TurnstileCheck {
	token: string;
	secret: string;
	address: string | null;
	// Null skips the hostname and action checks, which Cloudflare's test keys do not answer with real values.
	hostname: string | null;
}

// Throws when Turnstile cannot be reached, answers with something unexpected, or cannot judge the token because of the
// secret or a fault of its own, so the caller can tell an outage or a misconfiguration from a failed check.
export async function passesTurnstile(check: TurnstileCheck, fetcher: typeof fetch = fetch): Promise<boolean> {
	const form = new FormData();
	form.append("secret", check.secret);
	form.append("response", check.token);
	if (check.address !== null)
		form.append("remoteip", check.address);

	const response = await fetcher(verifyUrl, { method: "POST", body: form });
	if (!response.ok)
		throw new Error(`Turnstile answered ${response.status}.`);

	const verdict = verdictSchema.parse(await response.json());
	if (!verdict.success) {
		const codes = verdict["error-codes"];
		if (codes.some((code) => !tokenErrors.has(code)))
			throw new Error(`Turnstile could not check the token: ${codes.join(", ")}.`);
		return false;
	}
	if (check.hostname === null)
		return true;
	return verdict.hostname === check.hostname && verdict.action === turnstileAction;
}
