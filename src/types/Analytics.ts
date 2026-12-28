export enum AnalyticsEventName {
	ExperienceStart = "experience-start",
	Loaded = "loaded",
	DiscoveryRevealed = "discovery-revealed",
	QualityChanged = "quality-changed",
	TuneListened = "tune-listened",
	TuneFound = "tune-found",
	Error = "error",
	SessionEnd = "session-end",
}

export enum LoadOutcome {
	Ready = "ready",
	TimedOut = "timed-out",
	Fallback = "fallback",
}
