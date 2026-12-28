import { isRouteErrorResponse } from "react-router";
import { AnalyticsEventName } from "@/types/Analytics";
import { analyticsLimits } from "./analyticsLimits";
import type { AnalyticsEventInput } from "./eventSchema";

function clip(text: string, length: number): string {
	const trimmed = text.trim();
	return trimmed === "" ? "(none)" : trimmed.slice(0, length);
}

function errorName(error: unknown): string {
	if (isRouteErrorResponse(error))
		return "RouteErrorResponse";
	if (error instanceof Error)
		return error.name;
	return typeof error;
}

// A route can throw a response, such as a 404, which is a plain object rather than an Error.
export function describeError(error: unknown): string {
	if (isRouteErrorResponse(error))
		return `${error.status} ${error.statusText}`;
	if (error instanceof Error)
		return error.message;
	return String(error);
}

export function errorEvent(error: unknown): AnalyticsEventInput {
	return {
		name: AnalyticsEventName.Error,
		item: clip(errorName(error), analyticsLimits.errorNameLength),
		detail: clip(describeError(error), analyticsLimits.labelLength),
	};
}
