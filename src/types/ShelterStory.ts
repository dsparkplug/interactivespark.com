export interface StorySource {
	title: string;
	publisher: string;
	url: string;
}

// The story behind one of the bus shelter scenes. The overview is shown on the discovery card, and the whole story on
// the stories page, with its sources where it has facts of its own.
export interface ShelterStory {
	title: string;
	overview: string;
	paragraphs: readonly string[];
	sources: readonly StorySource[];
}

// Why there is a bus shelter in the forest at all, which opens the stories page.
export interface ShelterIntroduction {
	paragraphs: readonly string[];
	sources: readonly StorySource[];
}
