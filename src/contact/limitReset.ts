// The server counts messages per UTC day, so its limits reset at the next midnight UTC. Without a time zone, the time is
// given in the visitor's own.
export function limitResetTime(now: number, timeZone?: string): string {
	const today = new Date(now);
	const reset = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
	const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", timeZone }).format(reset);
	const localDay = new Intl.DateTimeFormat("en-CA", { timeZone });
	const day = localDay.format(reset) === localDay.format(now) ? "today" : "tomorrow";
	return `${time} ${day}`;
}
