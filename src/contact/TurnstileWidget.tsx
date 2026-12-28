import { type ReactNode, useEffect, useRef } from "react";
import { turnstileSiteKeyFor } from "@/content/contact";
import { useColourTheme } from "@/theme/useColourTheme";
import type { TurnstileApi } from "@/types/Turnstile";
import { turnstileAction } from "./contactLimits";
import { loadTurnstile } from "./turnstile";

interface TurnstileWidgetProps {
	className?: string;
	onToken: (token: string | null) => void;
	onError: () => void;
}

// A token works once, so the page remounts the widget, with a new key, after each attempt to send.
export function TurnstileWidget({ className, onToken, onError }: TurnstileWidgetProps): ReactNode {
	const containerRef = useRef<HTMLDivElement>(null);
	const handlers = useRef({ onToken, onError });
	const theme = useColourTheme();

	useEffect(() => {
		handlers.current = { onToken, onError };
	}, [onToken, onError]);

	useEffect(() => {
		let cancelled = false;
		let api: TurnstileApi | null = null;
		let widgetId: string | null = null;

		// Turnstile throws on options it does not accept, and its type allows a render that makes no widget.
		void loadTurnstile().then((loaded) => {
			const container = containerRef.current;
			if (cancelled || container === null)
				return;

			api = loaded;
			const id = loaded.render(container, {
				"sitekey": turnstileSiteKeyFor(window.location.hostname),
				"action": turnstileAction,
				"theme": theme,
				"callback": (token) => handlers.current.onToken(token),
				"expired-callback": () => handlers.current.onToken(null),
				"error-callback": () => handlers.current.onError(),
			});
			if (!id)
				throw new Error("Turnstile rendered no widget.");
			widgetId = id;
		}).catch((error: unknown) => {
			if (cancelled)
				return;

			console.warn("The Turnstile check could not start, so the contact form cannot send.", error);
			handlers.current.onError();
		});

		return () => {
			cancelled = true;
			if (api !== null && widgetId !== null)
				api.remove(widgetId);
		};
	}, [theme]);

	return <div ref={containerRef} className={className} />;
}
