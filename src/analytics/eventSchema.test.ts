import { describe, expect, it } from "vitest";
import { QualityLevel } from "@/experience/types/QualityLevel";
import { RendererBackend } from "@/experience/types/RendererBackend";
import { AnalyticsEventName, LoadOutcome } from "@/types/Analytics";
import { TrackSource } from "@/types/Music";
import { analyticsBatchSchema } from "./eventSchema";

const context = { renderer: RendererBackend.WebGl, quality: QualityLevel.Medium, reducedMotion: false, ago: 0 };

describe("analyticsBatchSchema", () => {
	it("accepts a tune listened with its track, source and seconds", () => {
		const batch = {
			events: [{
				...context,
				name: AnalyticsEventName.TuneListened,
				item: "spotify-0vp09QgBhShrQOL2w7P8k4",
				detail: TrackSource.Spotify,
				value: 42,
			}],
		};

		expect(analyticsBatchSchema.safeParse(batch).success).toBe(true);
	});

	it("rejects a field that does not belong to the event", () => {
		const batch = {
			events: [{ ...context, name: AnalyticsEventName.Loaded, detail: LoadOutcome.Ready, value: 1200, item: "night-ride" }],
		};

		expect(analyticsBatchSchema.safeParse(batch).success).toBe(false);
	});

	it("rejects an unknown event name", () => {
		const batch = { events: [{ ...context, name: "page-view" }] };

		expect(analyticsBatchSchema.safeParse(batch).success).toBe(false);
	});

	it("rejects an empty batch", () => {
		expect(analyticsBatchSchema.safeParse({ events: [] }).success).toBe(false);
	});
});
