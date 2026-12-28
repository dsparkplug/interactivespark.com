import { z } from "zod/mini";
import { DiscoveryType } from "@/experience/types/Discovery";
import values from "./discoveryNotes.json";
import { shelterStory } from "./shelterStories";

// The line under the discovery card's title: a fact for wildlife, an ACT place to ride, walk or camp for people and their
// gear. A gramophone has none, because its tune card stands in for the discovery card, and a bus shelter scene has its
// story's overview instead (see shelterStories).

// Long enough for two lines on a phone-width card. The tests hold every note to it.
export const maxNoteLength = 90;

// A note marked for Forest Life is also shown on that species' entry there. The rest stay a reward for finding the
// animal in the forest.
const markedNote = z.strictObject({ text: z.string(), forestLife: z.literal(true) });
const noteList = z.array(z.union([z.string(), markedNote]));

type Note = string | z.infer<typeof markedNote>;

const notesSchema = z.strictObject({
	[DiscoveryType.Kangaroo]: noteList,
	[DiscoveryType.Koala]: noteList,
	[DiscoveryType.Possum]: noteList,
	[DiscoveryType.Goanna]: noteList,
	[DiscoveryType.Wombat]: noteList,
	[DiscoveryType.Echidna]: noteList,
	[DiscoveryType.Frogmouth]: noteList,
	[DiscoveryType.Boobook]: noteList,
	[DiscoveryType.Lyrebird]: noteList,
	[DiscoveryType.SugarGlider]: noteList,
	[DiscoveryType.Cockatoo]: noteList,
	[DiscoveryType.RedBellyBlackSnake]: noteList,
	[DiscoveryType.Emu]: noteList,
	[DiscoveryType.CrimsonRosella]: noteList,
	[DiscoveryType.GardenOrbWeaver]: noteList,
	[DiscoveryType.MountainBike]: noteList,
	[DiscoveryType.Biker]: noteList,
	[DiscoveryType.Hiker]: noteList,
	[DiscoveryType.Tent]: noteList,
});

const parsed: Partial<Record<DiscoveryType, readonly Note[]>> = notesSchema.parse(values);
const noteTexts = new Map<DiscoveryType, readonly string[]>();
const forestLifeNotes = new Map<DiscoveryType, readonly string[]>();
for (const type of Object.values(DiscoveryType)) {
	const list = parsed[type] ?? [];
	noteTexts.set(type, list.map((note) => (typeof note === "string" ? note : note.text)));
	forestLifeNotes.set(type, list.flatMap((note) => (typeof note === "string" ? [] : [note.text])));
}

export function discoveryNotes(type: DiscoveryType): readonly string[] {
	if (type === DiscoveryType.Music)
		return [];
	const story = shelterStory(type);
	if (story)
		return [story.overview];
	return noteTexts.get(type) ?? [];
}

export function forestLifeFacts(type: DiscoveryType): readonly string[] {
	return forestLifeNotes.get(type) ?? [];
}
