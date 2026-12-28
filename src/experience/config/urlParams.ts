import { ignoreParam, parseSwitch } from "@/url/urlParam";
import { DiscoveryType, shelterTypes } from "../types/Discovery";
import type { ExperienceParams } from "../types/ExperienceParams";
import type { FixedPlacement } from "../types/FixedPlacement";
import { QualityLevel } from "../types/QualityLevel";
import { RendererPreference } from "../types/RendererBackend";

function parseEnum<T extends Record<string, string>>(name: string, enumObject: T, value: string | null): T[keyof T] | null {
	if (value === null)
		return null;

	const normalised = value.trim().toLowerCase();
	const match = Object.values(enumObject).find((member) => member === normalised);
	if (match === undefined)
		ignoreParam(name, value, `it is not one of ${Object.values(enumObject).join(", ")}`);
	return (match as T[keyof T] | undefined) ?? null;
}

function parseSeed(value: string | null): number | null {
	if (value === null)
		return null;

	const seed = value.trim() === "" ? Number.NaN : Number(value);
	if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
		ignoreParam("seed", value, "it is not a whole number from 0 to 4294967295");
		return null;
	}

	return seed;
}

function parseConfig(value: string | null): unknown {
	if (value === null)
		return undefined;

	try {
		return JSON.parse(value) as unknown;
	} catch {
		ignoreParam("config", value, "it is not valid JSON");
		return undefined;
	}
}

// Discovery types are camel case, so they are matched without regard to case.
function discoveryTypeNamed(value: string): DiscoveryType | undefined {
	const wanted = value.trim().toLowerCase();
	return Object.values(DiscoveryType).find((member) => member.toLowerCase() === wanted);
}

function parsePreview(value: string | null): ExperienceParams["preview"] {
	if (value === null)
		return null;
	if (value.trim().toLowerCase() === "all")
		return { all: true };

	const type = discoveryTypeNamed(value);
	if (!type) {
		ignoreParam("preview", value, "it is not a discovery type or \"all\"");
		return null;
	}

	return { all: false, type };
}

type Spot = Omit<FixedPlacement, "type">;

// Clear of the trail beside the spark, close enough to see well.
const defaultPlace = { ahead: 6, side: 3 };
// A shelter's scene waits until the torch lights the whole shelter, and a wide shelter that near and that far to the
// side can sit partly outside the beam, so a shelter stands further ahead, nearer the middle of the beam but still
// clear of the trail.
const shelterPlace = { ahead: 8, side: 2.5 };
const placeReach = 40;

function parsePlace(value: string | null, at: string | null): ExperienceParams["place"] {
	if (value === null) {
		if (at !== null)
			ignoreParam("at", at, "it applies only with ?place");
		return null;
	}

	const type = discoveryTypeNamed(value);
	if (!type) {
		ignoreParam("place", value, "it is not a discovery type");
		return null;
	}

	return { type, ...parseAt(at, shelterTypes.has(type) ? shelterPlace : defaultPlace) };
}

// Two numbers, such as "6,-2": metres ahead of the camera, and to its right.
function parseAt(value: string | null, fallback: Readonly<Spot>): Spot {
	if (value === null)
		return fallback;

	const parts = value.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part)));
	const [ahead = Number.NaN, side = Number.NaN] = parts;
	if (parts.length !== 2 || !(ahead > 0 && ahead <= placeReach) || !(Math.abs(side) <= placeReach)) {
		ignoreParam("at", value, `it must be two numbers, metres ahead from above 0 to ${placeReach} and to the side up to ${placeReach} either way`);
		return fallback;
	}

	return { ahead, side };
}

const previewScaleMin = 0.1;
const previewScaleMax = 10;

// A comma-separated list such as "1,1.3,1.5". Anything that is not a sensible scale is dropped.
function parseScales(value: string | null): number[] {
	if (value === null)
		return [1];

	const parts = value.split(",");
	const scales = parts.map(Number).filter((scale) => scale >= previewScaleMin && scale <= previewScaleMax);
	if (scales.length < parts.length)
		ignoreParam("scale", value, `each scale must be a number from ${previewScaleMin} to ${previewScaleMax}, so some were dropped`);
	return scales.length > 0 ? scales : [1];
}

export function parseExperienceParams(search: string): ExperienceParams {
	const params = new URLSearchParams(search);

	return {
		seed: parseSeed(params.get("seed")),
		quality: parseEnum("quality", QualityLevel, params.get("quality")),
		renderer: parseEnum("renderer", RendererPreference, params.get("renderer")) ?? RendererPreference.Auto,
		debug: parseSwitch("debug", params.get("debug"), false),
		test: parseSwitch("test", params.get("test"), false),
		config: parseConfig(params.get("config")),
		preview: parsePreview(params.get("preview")),
		previewScales: parseScales(params.get("scale")),
		previewEyeshine: parseSwitch("eyeshine", params.get("eyeshine"), true),
		previewThreat: parseSwitch("threat", params.get("threat"), false),
		place: parsePlace(params.get("place"), params.get("at")),
	};
}
