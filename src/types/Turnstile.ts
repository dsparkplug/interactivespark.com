// The parts of Cloudflare Turnstile's browser API that the contact form uses.
export interface TurnstileOptions {
	"sitekey": string;
	"action": string;
	"theme": string;
	"callback": (token: string) => void;
	"expired-callback": () => void;
	"error-callback": () => void;
}

export interface TurnstileApi {
	render: (container: HTMLElement, options: TurnstileOptions) => string | null | undefined;
	remove: (widgetId: string) => void;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
		onTurnstileLoad?: () => void;
	}
}
