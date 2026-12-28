import { z } from "zod";
import { DiscoveryType } from "../experience/types/Discovery";
import { QualityLevel } from "../experience/types/QualityLevel";
import { RendererBackend } from "../experience/types/RendererBackend";
import { AnalyticsEventName, LoadOutcome } from "../types/Analytics";
import { TrackSource } from "../types/Music";
import { analyticsLimits } from "./analyticsLimits";

const trackId = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const errorMessage = z.string().min(1).max(analyticsLimits.labelLength);
const seconds = z.number().min(0).max(analyticsLimits.maxSeconds);

const contextShape = {
	renderer: z.enum(RendererBackend),
	quality: z.enum(QualityLevel).nullable(),
	reducedMotion: z.boolean(),
};

const sentShape = { ...contextShape, ago: z.number().int().min(0).max(analyticsLimits.maxAgeMs) };

const analyticsEventSchema = z.discriminatedUnion("name", [
	z.strictObject({ ...sentShape, name: z.literal(AnalyticsEventName.ExperienceStart) }),
	z.strictObject({
		...sentShape,
		name: z.literal(AnalyticsEventName.Loaded),
		detail: z.enum(LoadOutcome),
		value: z.number().min(0).max(analyticsLimits.maxLoadMs),
	}),
	z.strictObject({ ...sentShape, name: z.literal(AnalyticsEventName.DiscoveryRevealed), item: z.enum(DiscoveryType) }),
	z.strictObject({ ...sentShape, name: z.literal(AnalyticsEventName.QualityChanged), item: z.enum(QualityLevel) }),
	z.strictObject({
		...sentShape,
		name: z.literal(AnalyticsEventName.TuneListened),
		item: trackId,
		detail: z.enum(TrackSource),
		value: seconds,
	}),
	z.strictObject({ ...sentShape, name: z.literal(AnalyticsEventName.TuneFound), item: trackId, detail: z.enum(TrackSource) }),
	z.strictObject({
		...sentShape,
		name: z.literal(AnalyticsEventName.Error),
		item: z.string().min(1).max(analyticsLimits.errorNameLength),
		detail: errorMessage,
	}),
	z.strictObject({
		...sentShape,
		name: z.literal(AnalyticsEventName.SessionEnd),
		value: seconds,
		count: z.number().int().min(0).max(analyticsLimits.maxCount),
	}),
]);

export const analyticsBatchSchema = z.strictObject({
	events: z.array(analyticsEventSchema).min(1).max(analyticsLimits.batchSize),
});

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type AnalyticsBatch = z.infer<typeof analyticsBatchSchema>;
export type AnalyticsContext = z.infer<z.ZodObject<typeof contextShape>>;
export type AnalyticsEventInput = DistributiveOmit<AnalyticsEvent, keyof typeof sentShape>;
