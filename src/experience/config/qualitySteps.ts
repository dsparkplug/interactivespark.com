import { QualityLevel } from "../types/QualityLevel";

const lower: Record<QualityLevel, QualityLevel> = {
	[QualityLevel.High]: QualityLevel.Medium,
	[QualityLevel.Medium]: QualityLevel.Low,
	[QualityLevel.Low]: QualityLevel.Low,
};

const higher: Record<QualityLevel, QualityLevel> = {
	[QualityLevel.Low]: QualityLevel.Medium,
	[QualityLevel.Medium]: QualityLevel.High,
	[QualityLevel.High]: QualityLevel.High,
};

export function lowerQuality(level: QualityLevel): QualityLevel {
	return lower[level];
}

export function higherQuality(level: QualityLevel): QualityLevel {
	return higher[level];
}
