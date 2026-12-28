import { isLocalHostname } from "@/url/localHostname";
import { parseSwitch, switchValue } from "@/url/urlParam";
import { AnalyticsTracker } from "./AnalyticsTracker";
import { startMusicListening } from "./musicListening";

export interface TrackingEnvironment {
	search: string;
	hostname: string;
	webdriver: boolean;
	dev: boolean;
	canBeacon: boolean;
}

const endpoint = "/api/events";
const interactionEvents = ["pointerdown", "keydown"] as const;

export function isTrackingEnabled(environment: TrackingEnvironment): boolean {
	const params = new URLSearchParams(environment.search);
	if (!environment.canBeacon)
		return false;
	if (parseSwitch("analytics", params.get("analytics"), false))
		return true;

	const local = isLocalHostname(environment.hostname);
	const testing = switchValue(params.get("test"), false) || switchValue(params.get("debug"), false);
	return !environment.dev && !local && !environment.webdriver && !testing;
}

function browserEnvironment(): TrackingEnvironment | null {
	if (typeof window === "undefined")
		return null;

	return {
		search: window.location.search,
		hostname: window.location.hostname,
		webdriver: navigator.webdriver,
		dev: import.meta.env.DEV,
		canBeacon: typeof navigator.sendBeacon === "function",
	};
}

function createTracker(): AnalyticsTracker {
	const environment = browserEnvironment();
	const transport = {
		now: () => performance.now(),
		send: (body: string) => navigator.sendBeacon(endpoint, body),
	};
	return new AnalyticsTracker(transport, environment !== null && isTrackingEnabled(environment));
}

export const analytics = createTracker();

export function startAnalytics(): void {
	if (!analytics.enabled)
		return;

	const interact = (): void => {
		analytics.interact();
		for (const type of interactionEvents)
			window.removeEventListener(type, interact, true);
	};
	startMusicListening(analytics);
	for (const type of interactionEvents)
		window.addEventListener(type, interact, { capture: true, passive: true });
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden")
			analytics.hide();
	});
	window.addEventListener("pagehide", () => analytics.hide());
}
