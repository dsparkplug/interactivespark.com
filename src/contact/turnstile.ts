import type { TurnstileApi } from "@/types/Turnstile";

const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad";

// A script that hangs, or one an extension stubs so it never calls back, counts as a failure after this long.
export const turnstileLoadTimeoutMs = 15_000;

let pending: Promise<TurnstileApi> | null = null;

// Loaded only by the contact page, so other pages never contact Cloudflare's challenge service. A failure lets the
// next call try again.
export function loadTurnstile(): Promise<TurnstileApi> {
	if (window.turnstile)
		return Promise.resolve(window.turnstile);

	pending ??= new Promise((resolve, reject) => {
		const script = document.createElement("script");
		let settled = false;
		const finish = (api: TurnstileApi | undefined): void => {
			if (settled)
				return;

			settled = true;
			window.clearTimeout(timer);
			if (api) {
				resolve(api);
				return;
			}
			script.remove();
			pending = null;
			reject(new Error("Turnstile failed to load."));
		};
		const timer = window.setTimeout(() => finish(undefined), turnstileLoadTimeoutMs);
		window.onTurnstileLoad = () => finish(window.turnstile);
		script.src = scriptUrl;
		script.async = true;
		script.onerror = () => finish(undefined);
		document.head.append(script);
	});
	return pending;
}
