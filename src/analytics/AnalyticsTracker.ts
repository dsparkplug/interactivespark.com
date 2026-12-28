import { RendererBackend } from "@/experience/types/RendererBackend";
import { AnalyticsEventName } from "@/types/Analytics";
import { analyticsLimits, millisecondsPerSecond } from "./analyticsLimits";
import type { AnalyticsContext, AnalyticsEvent, AnalyticsEventInput } from "./eventSchema";

interface AnalyticsTransport {
	now: () => number;
	// Reports whether the browser accepted the batch for delivery.
	send: (body: string) => boolean;
}

interface QueuedEvent {
	event: AnalyticsEventInput;
	context: AnalyticsContext;
	at: number;
}

// Enough queued events to send without waiting for the page to be hidden, below a full batch.
export const flushThreshold = 20;
const encoder = new TextEncoder();

// Events wait until the visitor first interacts, so crawlers and link previews that only load the page never send
// anything. A revealed discovery counts, since only a person guiding the spark finds one, and a desktop visitor can
// steer with the mouse alone without ever clicking. The session's length is measured up to the first time the page is
// hidden after an interaction, because a phone can discard a background tab without any further event. Only a visit
// that started the forest has a session, so a visitor who only reads the other pages sends none.
export class AnalyticsTracker {
	private readonly _transport: AnalyticsTransport;
	private readonly _enabled: boolean;
	private readonly _queue: QueuedEvent[] = [];
	private readonly _hideHooks = new Set<() => void>();
	private _context: AnalyticsContext = { renderer: RendererBackend.Pending, quality: null, reducedMotion: false };
	private _interacted = false;
	private _forestStartedAt: number | null = null;
	private _sessionEnded = false;
	private _discoveries = 0;

	constructor(transport: AnalyticsTransport, enabled: boolean) {
		this._transport = transport;
		this._enabled = enabled;
	}

	get enabled(): boolean {
		return this._enabled;
	}

	setContext(context: Partial<AnalyticsContext>): void {
		this._context = { ...this._context, ...context };
	}

	track(event: AnalyticsEventInput): void {
		if (!this._enabled)
			return;
		if (event.name === AnalyticsEventName.ExperienceStart)
			this._forestStartedAt ??= this._transport.now();
		if (this._queue.length >= analyticsLimits.batchSize)
			this.send();
		if (this._queue.length >= analyticsLimits.batchSize)
			return;

		if (event.name === AnalyticsEventName.DiscoveryRevealed) {
			this._discoveries++;
			this._interacted = true;
		}
		this._queue.push({ event, context: this._context, at: this._transport.now() });
		if (this._queue.length >= flushThreshold)
			this.send();
	}

	interact(): void {
		this._interacted = true;
		if (this._queue.length >= flushThreshold)
			this.send();
	}

	onHide(hook: () => void): () => void {
		this._hideHooks.add(hook);
		return () => {
			this._hideHooks.delete(hook);
		};
	}

	hide(): void {
		if (!this._enabled)
			return;

		for (const hook of this._hideHooks)
			hook();
		// Before an interaction nothing can be sent, so the session runs on to the first hide that can report it.
		if (!this._sessionEnded && this._interacted && this._forestStartedAt !== null) {
			this._sessionEnded = true;
			const elapsed = Math.round((this._transport.now() - this._forestStartedAt) / millisecondsPerSecond);
			const seconds = Math.min(analyticsLimits.maxSeconds, elapsed);
			this.track({ name: AnalyticsEventName.SessionEnd, value: seconds, count: this._discoveries });
		}
		this.send();
	}

	// The server rejects a whole batch over its limits, so events too old to record are dropped and a batch too large
	// to accept is sent in parts.
	private send(): void {
		if (!this._interacted)
			return;

		const now = this._transport.now();
		const fresh = this._queue.filter(({ at }) => now - at <= analyticsLimits.maxAgeMs);
		this._queue.splice(0, this._queue.length, ...fresh);
		while (this._queue.length > 0) {
			let count = this._queue.length;
			let body = this.body(count, now);
			while (count > 1 && encoder.encode(body).length > analyticsLimits.maxBodyBytes) {
				count = Math.ceil(count / 2);
				body = this.body(count, now);
			}
			if (!this._transport.send(body))
				return;

			this._queue.splice(0, count);
		}
	}

	private body(count: number, now: number): string {
		const events: AnalyticsEvent[] = this._queue.slice(0, count).map(({ event, context, at }) => ({
			...event,
			...context,
			ago: Math.max(0, Math.round(now - at)),
		}));
		return JSON.stringify({ events });
	}
}
