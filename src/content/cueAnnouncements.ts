export enum CueKind {
	Eyes = "eyes",
	Shelter = "shelter",
}

interface CueWords {
	seen: string;
	advice: string;
	rideAdvice: string;
	stopped: string;
}

// What the screen reader hears about what waits ahead on the trail, which is otherwise only seen.
export const cueWords: Record<CueKind, CueWords> = {
	[CueKind.Eyes]: {
		seen: "Eyes glint in the dark ahead.",
		advice: "Go closer, then stop and let the light reach them.",
		rideAdvice: "Your ride will stop when you are close enough.",
		stopped: "You have stopped near the eyes. Wait for the light to reach them.",
	},
	[CueKind.Shelter]: {
		seen: "A bus shelter stands in the dark ahead.",
		advice: "Go closer, then stop and let the light reach inside.",
		rideAdvice: "Your ride will stop when you are close enough.",
		stopped: "You have stopped near the bus shelter. Wait for the light to reach inside.",
	},
};
