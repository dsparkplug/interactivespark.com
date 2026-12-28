import { DiscoveryType } from "@/experience/types/Discovery";

// What the discovery card calls each discovery, what the tally calls it, and what the screen reader announces when it
// is revealed.
interface DiscoveryText {
	name: string;
	label: string;
	announcement: string;
}

const text: Record<DiscoveryType, DiscoveryText> = {
	[DiscoveryType.Kangaroo]: {
		name: "an eastern grey kangaroo",
		label: "Kangaroo",
		announcement: "An eastern grey kangaroo watches from the dark.",
	},
	[DiscoveryType.Koala]: {
		name: "a koala",
		label: "Koala",
		announcement: "A koala clings to a gum tree above you.",
	},
	[DiscoveryType.Possum]: {
		name: "a common brushtail possum",
		label: "Possum",
		announcement: "A brushtail possum peers down from a branch.",
	},
	[DiscoveryType.Goanna]: {
		name: "a Rosenberg's goanna",
		label: "Goanna",
		announcement: "A Rosenberg's goanna lies still on the forest floor.",
	},
	[DiscoveryType.MountainBike]: {
		name: "a mountain bike",
		label: "Mountain bike",
		announcement: "A mountain bike leans against a tree.",
	},
	[DiscoveryType.Biker]: {
		name: "a mountain biker",
		label: "Mountain biker",
		announcement: "A mountain biker rests beside a tree, helmet light glowing.",
	},
	[DiscoveryType.Hiker]: {
		name: "a hiker",
		label: "Hiker",
		announcement: "A hiker's head torch glimmers through the trees.",
	},
	[DiscoveryType.Tent]: {
		name: "a campsite",
		label: "Campsite",
		announcement: "A campfire flickers beside a tent in a clearing.",
	},
	[DiscoveryType.Wombat]: {
		name: "a common wombat",
		label: "Wombat",
		announcement: "A wombat trundles through the undergrowth.",
	},
	[DiscoveryType.Echidna]: {
		name: "a short-beaked echidna",
		label: "Echidna",
		announcement: "A short-beaked echidna snuffles among the leaves.",
	},
	[DiscoveryType.Frogmouth]: {
		name: "a tawny frogmouth",
		label: "Tawny frogmouth",
		announcement: "A tawny frogmouth sits motionless on a branch.",
	},
	[DiscoveryType.Boobook]: {
		name: "a southern boobook",
		label: "Southern boobook",
		announcement: "A southern boobook looks around from a branch.",
	},
	[DiscoveryType.Lyrebird]: {
		name: "a superb lyrebird",
		label: "Lyrebird",
		announcement: "A superb lyrebird pauses, tail trailing behind it.",
	},
	[DiscoveryType.SugarGlider]: {
		name: "a sugar glider",
		label: "Sugar glider",
		announcement: "A sugar glider clings to a trunk, eyes wide.",
	},
	[DiscoveryType.Cockatoo]: {
		name: "a sulphur-crested cockatoo",
		label: "Cockatoo",
		announcement: "A sulphur-crested cockatoo roosts on a low branch.",
	},
	[DiscoveryType.RedBellyBlackSnake]: {
		name: "a red-bellied black snake",
		label: "Red-bellied black snake",
		announcement: "A red-bellied black snake lies across the leaves.",
	},
	[DiscoveryType.Emu]: {
		name: "an emu",
		label: "Emu",
		announcement: "An emu stands tall among the trees, watching you.",
	},
	[DiscoveryType.CrimsonRosella]: {
		name: "a crimson rosella",
		label: "Crimson rosella",
		announcement: "A crimson rosella sleeps on a branch, its eyes closed.",
	},
	[DiscoveryType.GardenOrbWeaver]: {
		name: "a garden orb-weaver",
		label: "Garden orb-weaver",
		announcement: "A garden orb-weaver rests at the centre of its web.",
	},
	[DiscoveryType.ShadowPassenger]: {
		name: "a passenger's shadow",
		label: "Shadow passenger",
		announcement: "A passenger's shadow sits on the bench of an empty bus shelter.",
	},
	[DiscoveryType.BogongMoths]: {
		name: "a swarm of Bogong moths",
		label: "Bogong moths",
		announcement: "Bogong moths pour out of an empty bus shelter and circle your light.",
	},
	[DiscoveryType.BurningAirman]: {
		name: "the burning airman",
		label: "Burning airman",
		announcement: "A figure in flames bursts from an empty bus shelter and runs off into the trees.",
	},
	[DiscoveryType.Yowie]: {
		name: "the Brindabella Yowie",
		label: "Yowie",
		announcement: "Something huge lunged from an empty bus shelter and put out your light. Now there is only forest.",
	},
	[DiscoveryType.Music]: {
		name: "a tune",
		label: "Tune",
		announcement: "A melody drifts between the trees.",
	},
};

export function discoveryName(type: DiscoveryType): string {
	return text[type].name;
}

export function discoveryLabel(type: DiscoveryType): string {
	return text[type].label;
}

export function discoveryAnnouncement(type: DiscoveryType): string {
	return text[type].announcement;
}
