import { beforeEach, describe, expect, it } from "vitest";
import { DiscoveryType } from "@/experience/types/Discovery";
import { QualityLevel } from "@/experience/types/QualityLevel";
import { RendererBackend } from "@/experience/types/RendererBackend";
import { AnalyticsEventName } from "@/types/Analytics";
import { analyticsLimits } from "./analyticsLimits";
import { AnalyticsTracker, flushThreshold } from "./AnalyticsTracker";
import { type AnalyticsBatch, analyticsBatchSchema } from "./eventSchema";

class FakeTransport {
	time = 0;
	accepts = true;
	readonly sent: AnalyticsBatch[] = [];
	readonly sizes: number[] = [];
	readonly now = (): number => this.time;
	readonly send = (body: string): boolean => {
		if (this.accepts) {
			this.sent.push(analyticsBatchSchema.parse(JSON.parse(body)));
			this.sizes.push(new TextEncoder().encode(body).length);
		}
		return this.accepts;
	};

	get events(): AnalyticsBatch["events"] {
		return this.sent.flatMap((batch) => batch.events);
	}
}

const start = { name: AnalyticsEventName.ExperienceStart } as const;

describe("AnalyticsTracker", () => {
	let transport: FakeTransport;
	let tracker: AnalyticsTracker;

	beforeEach(() => {
		transport = new FakeTransport();
		tracker = new AnalyticsTracker(transport, true);
	});

	it("sends nothing before the visitor interacts, even when the page is hidden", () => {
		tracker.track(start);

		tracker.hide();

		expect(transport.sent).toEqual([]);
	});

	it("counts a revealed discovery as an interaction, so a visitor who only steers is still sent", () => {
		tracker.track(start);
		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Emu });

		tracker.hide();

		expect(transport.sent[0]?.events.map((event) => event.name)).toEqual([
			AnalyticsEventName.ExperienceStart,
			AnalyticsEventName.DiscoveryRevealed,
			AnalyticsEventName.SessionEnd,
		]);
	});

	it("sends the held events in one batch when the page is hidden after an interaction", () => {
		tracker.track(start);
		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Koala });
		tracker.interact();

		tracker.hide();

		expect(transport.sent).toHaveLength(1);
		expect(transport.sent[0]?.events.map((event) => event.name)).toEqual([
			AnalyticsEventName.ExperienceStart,
			AnalyticsEventName.DiscoveryRevealed,
			AnalyticsEventName.SessionEnd,
		]);
	});

	it("records how long ago each event happened when the batch is sent", () => {
		tracker.interact();
		transport.time = 1000;
		tracker.track(start);
		transport.time = 4500;

		tracker.hide();

		expect(transport.sent[0]?.events[0]?.ago).toBe(3500);
	});

	it("stamps each event with the context at the moment it was tracked", () => {
		tracker.interact();
		tracker.setContext({ renderer: RendererBackend.WebGpu, quality: QualityLevel.High });
		tracker.track(start);
		tracker.setContext({ quality: QualityLevel.Low });
		tracker.track({ name: AnalyticsEventName.QualityChanged, item: QualityLevel.High });

		tracker.hide();

		const [first, second] = transport.sent[0]?.events ?? [];
		expect(first).toMatchObject({ renderer: RendererBackend.WebGpu, quality: QualityLevel.High, reducedMotion: false });
		expect(second).toMatchObject({ renderer: RendererBackend.WebGpu, quality: QualityLevel.Low });
	});

	it("ends the session once, at the first hide, with its length and the discoveries found", () => {
		tracker.interact();
		tracker.track(start);
		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Wombat });
		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Possum });
		transport.time = 90_400;

		tracker.hide();
		transport.time = 200_000;
		tracker.hide();

		const ends = transport.sent.flatMap((batch) => batch.events).filter((event) => event.name === AnalyticsEventName.SessionEnd);
		expect(ends).toEqual([expect.objectContaining({ value: 90, count: 2 })]);
	});

	it("measures the session to the first hide after an interaction, not to an earlier hide", () => {
		tracker.track(start);
		transport.time = 8_000;
		tracker.hide();
		transport.time = 20_000;
		tracker.interact();
		transport.time = 620_000;

		tracker.hide();

		expect(transport.events.filter((event) => event.name === AnalyticsEventName.SessionEnd))
			.toEqual([expect.objectContaining({ value: 620 })]);
	});

	it("runs the hide hooks before sending, so their events go in the same batch", () => {
		tracker.interact();
		tracker.onHide(() => tracker.track(start));

		tracker.hide();

		expect(transport.sent).toHaveLength(1);
		expect(transport.sent[0]?.events[0]?.name).toBe(AnalyticsEventName.ExperienceStart);
	});

	it("keeps a batch the browser refuses and sends it with the next one", () => {
		tracker.interact();
		tracker.track(start);
		transport.accepts = false;
		tracker.hide();

		transport.accepts = true;
		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Koala });
		tracker.hide();

		expect(transport.sent.map((batch) => batch.events.map((event) => event.name))).toEqual([[
			AnalyticsEventName.ExperienceStart,
			AnalyticsEventName.SessionEnd,
			AnalyticsEventName.DiscoveryRevealed,
		]]);
	});

	it("sends a batch early once enough events are waiting", () => {
		tracker.interact();

		for (let i = 0; i < flushThreshold; i++)
			tracker.track(start);

		expect(transport.sent).toHaveLength(1);
		expect(transport.sent[0]?.events).toHaveLength(flushThreshold);
	});

	it("holds at most one batch's worth of events while waiting for an interaction", () => {
		for (let i = 0; i < 80; i++)
			tracker.track(start);

		tracker.interact();

		expect(transport.events).toHaveLength(analyticsLimits.batchSize);
	});

	it("still records the end of the session after a full batch waited for the interaction", () => {
		for (let i = 0; i < analyticsLimits.batchSize; i++)
			tracker.track(start);
		tracker.interact();

		tracker.track({ name: AnalyticsEventName.DiscoveryRevealed, item: DiscoveryType.Koala });
		tracker.hide();

		expect(transport.events.slice(-2).map((event) => event.name))
			.toEqual([AnalyticsEventName.DiscoveryRevealed, AnalyticsEventName.SessionEnd]);
	});

	it("drops events too old for the server to record", () => {
		tracker.track(start);
		transport.time = analyticsLimits.maxAgeMs + 1;
		tracker.interact();

		tracker.hide();

		expect(transport.events.map((event) => event.name)).toEqual([AnalyticsEventName.SessionEnd]);
	});

	it("measures the session from the forest starting, not from the time spent on other pages before it", () => {
		transport.time = 300_000;
		tracker.track(start);
		tracker.interact();

		transport.time = 342_000;
		tracker.hide();

		expect(transport.events.filter((event) => event.name === AnalyticsEventName.SessionEnd))
			.toEqual([expect.objectContaining({ value: 42 })]);
	});

	it("caps the session's length at the most the server accepts", () => {
		tracker.interact();
		tracker.track(start);
		transport.time = 2 * analyticsLimits.maxSeconds * 1000;

		tracker.hide();

		expect(transport.events.filter((event) => event.name === AnalyticsEventName.SessionEnd))
			.toEqual([expect.objectContaining({ value: analyticsLimits.maxSeconds })]);
	});

	it("ends no session for a visit that never started the forest, but still sends its other events", () => {
		tracker.interact();
		tracker.track({ name: AnalyticsEventName.Error, item: "TypeError", detail: "/privacy" });

		tracker.hide();

		expect(transport.events.map((event) => event.name)).toEqual([AnalyticsEventName.Error]);
	});

	it("sends nothing for a visit to the other pages that only interacts", () => {
		tracker.interact();

		tracker.hide();

		expect(transport.sent).toEqual([]);
	});

	it("splits a batch too large for the server into batches that fit", () => {
		const longError = {
			name: AnalyticsEventName.Error,
			item: "e".repeat(analyticsLimits.errorNameLength),
			detail: "d".repeat(analyticsLimits.labelLength),
		} as const;
		tracker.track(start);
		for (let i = 1; i < analyticsLimits.batchSize; i++)
			tracker.track(longError);
		tracker.interact();

		tracker.hide();

		expect(transport.sent.length).toBeGreaterThan(1);
		expect(Math.max(...transport.sizes)).toBeLessThanOrEqual(analyticsLimits.maxBodyBytes);
		expect(transport.events).toHaveLength(analyticsLimits.batchSize + 1);
	});

	it("does nothing when disabled", () => {
		const disabled = new AnalyticsTracker(transport, false);
		disabled.interact();
		disabled.track(start);

		disabled.hide();

		expect(transport.sent).toEqual([]);
	});
});
