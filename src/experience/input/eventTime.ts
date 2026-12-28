const millisecondsPerSecond = 1000;

// Event timestamps are in milliseconds, while duration settings are in seconds.
export function secondsBetween(fromTimeStamp: number, toTimeStamp: number): number {
	return (toTimeStamp - fromTimeStamp) / millisecondsPerSecond;
}
