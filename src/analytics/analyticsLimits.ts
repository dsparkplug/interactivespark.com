// Shared by the browser and the Pages Function, so it imports by relative path only.
export const millisecondsPerSecond = 1000;
export const millisecondsPerDay = 86_400_000;

export const analyticsLimits = {
	batchSize: 50,
	maxBodyBytes: 16_384,
	labelLength: 200,
	errorNameLength: 100,
	maxAgeMs: millisecondsPerDay,
	maxSeconds: 86_400,
	maxLoadMs: 600_000,
	maxCount: 10_000,
};
