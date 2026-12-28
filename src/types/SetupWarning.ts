// How each console warning that the page is not set up as asked begins: a setting refused, a URL parameter ignored, or
// a model, texture, bone or light missing. The end-to-end tests fail on any of them, so each warning is written from
// its entry here, and rewording one cannot drop it from that check.
export enum SetupWarning {
	ConfigurationIssues = "Configuration issues",
	IgnoredParameter = "Ignoring ?",
	FailedToLoad = "Failed to load",
	MissingBone = "The model has no bone named",
	MushroomShape = "The mushroom model has no",
	// three's own warning when a light has no node registered for it, which leaves the forest dark.
	LightNode = "Light node not found",
}
