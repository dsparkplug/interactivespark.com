import { QualityLevel } from "../types/QualityLevel";

const lowCoreCount = 4;

export function detectQuality(): QualityLevel {
	if (typeof window === "undefined")
		return QualityLevel.High;

	const coarse = window.matchMedia("(pointer: coarse)").matches;
	const cores = navigator.hardwareConcurrency || lowCoreCount;
	if (cores <= lowCoreCount)
		return coarse ? QualityLevel.Low : QualityLevel.Medium;
	return coarse ? QualityLevel.Medium : QualityLevel.High;
}
