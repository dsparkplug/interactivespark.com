import type { DiscoveryType } from "../experience/types/Discovery";
import type { Licence } from "./Credit";

export enum ForestLifeGroup {
	Mammals = "mammals",
	Birds = "birds",
	ReptilesAndSpiders = "reptiles-and-spiders",
	TreesAndShrubs = "trees-and-shrubs",
	GroundPlants = "grasses-ferns-and-flowers",
	Fungi = "fungi",
}

export interface PhotoCredit {
	author: string;
	url: string;
	licence: Licence;
}

// A photo without a credit is the site author's own. A hidden location names only the region, because iNaturalist
// hides where a threatened species was seen.
export interface ForestLifePhoto {
	src: string;
	location?: string;
	locationHidden?: boolean;
	credit?: PhotoCredit;
}

export interface ForestLifeEntry {
	name: string;
	scientificName: string;
	group: ForestLifeGroup;
	about: string;
	whyHere: string;
	// The discovery that brings the species into the forest. Its notes marked for Forest Life in discoveryNotes.json are
	// shown on its entry.
	discovery?: DiscoveryType;
	photo: ForestLifePhoto;
}
