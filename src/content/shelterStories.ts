import { DiscoveryType } from "@/experience/types/Discovery";
import type { ShelterIntroduction, ShelterStory } from "@/types/ShelterStory";

// Long enough for four lines on a phone-width card. The tests hold every overview to it.
export const maxOverviewLength = 300;

export const shelterIntroduction: ShelterIntroduction = {
	paragraphs: [
		"Anyone who has waited for a bus in Canberra knows the curved orange bench inside a round concrete shelter. When "
		+ "the shelters were new, a reader wrote to the Canberra Times likening them to orange-spotted fungi.",
		"Clem Cummings designed them in 1974 for the National Capital Development Commission, and the first 98 went up in "
		+ "1975. They were made to be moved: when a bus route changes, a shelter can be taken away and set down at a new "
		+ "stop.",
		"Several hundred are still in use around Canberra. They won the Sir Roy Grounds Award for Enduring Architecture in "
		+ "2021, and were added to the ACT Heritage Register in August 2026.",
	],
	sources: [
		{
			title: "Concrete monstrosities or Canberra icons?",
			publisher: "ArchivesACT, Find of the Month, May 2016",
			url: "https://www.archives.act.gov.au/find_of_the_month/2016/may/previous-find-of-the-month-52016-page-1",
		},
		{
			title: "Canberra's pre-cast concrete bus shelters: background information",
			publisher: "ACT Government",
			url: "https://www.act.gov.au/__data/assets/pdf_file/0009/3108384/Object-Canberras-Pre-cast-Concrete-Bus-Shelters-Background-Information-.pdf",
		},
		{
			title: "Deserted Canberra bus shelters rehomed across the ACT",
			publisher: "The Canberra Times",
			url: "https://www.canberratimes.com.au/story/7086712/deserted-canberra-bus-shelters-rehomed-across-the-act/",
		},
		{
			title: "Heritage (Decision about Registration of Canberra's Precast Concrete Bus Shelters) Notice 2026",
			publisher: "ACT Legislation Register",
			url: "https://legislation.act.gov.au/ni/2026-368/",
		},
		{
			title: "Heritage listing for a Canberra icon",
			publisher: "Australian Institute of Architects",
			url: "https://www.architecture.com.au/archives/news_media_articles/heritage-listing-for-a-canberra-icon",
		},
	],
};

const stories: Partial<Record<DiscoveryType, ShelterStory>> = {
	[DiscoveryType.ShadowPassenger]: {
		title: "The shadow passenger",
		overview: "Clem Cummings designed Canberra's round concrete bus shelters in 1974, and several hundred are still in "
			+ "use. Once likened to orange-spotted fungi, they are now heritage-listed. This one has waited in the bush so "
			+ "long that only a passenger's shadow is left.",
		paragraphs: [
			"The bench is empty, but a passenger's shadow sits on the curved back wall. It turns towards your light, then "
			+ "shuffles along to make room.",
		],
		// Its facts are the shelters' own, which the introduction gives with their sources.
		sources: [],
	},
	[DiscoveryType.BogongMoths]: {
		title: "The Bogong moths",
		overview: "Each spring, Bogong moths fly as far as 1,000 km by night to rest through summer in cool rock crevices "
			+ "in the Alps, steering partly by the stars. City lights draw them off course, and in 1988 they swarmed the "
			+ "new Parliament House. A lit bus shelter is hard for them to resist.",
		paragraphs: [
			"In 1988, months after Parliament House opened, its lights drew in thousands of Bogong moths. They were on their "
			+ "way to the mountains, and light leads them astray.",
			"Each spring the moths fly from the inland plains of Queensland, New South Wales and Victoria to the Australian "
			+ "Alps, some of them about 1,000 kilometres, travelling by night. They spend the summer packed into cool caves "
			+ "and rock crevices, up to 17,000 on a single square metre of rock. Mount Gingera, in the Brindabellas, is the "
			+ "northernmost of their known summer roosts. In autumn they fly back to the plains to breed.",
			"In 2025, scientists reported in Nature that the moths steer by the stars, the first insects known to use them "
			+ "to guide a long migration. They also sense the Earth's magnetic field, which keeps them on course on cloudy "
			+ "nights.",
			"Ngunnawal people gathered the moths as food. When they were plentiful, groups that usually travelled apart "
			+ "sometimes came together in gatherings of a thousand or more people.",
			"Mountain pygmy-possums still wake from hibernation hungry for them. But after severe drought the moths' numbers "
			+ "crashed, and in 2021 the Bogong moth was listed as Endangered on the IUCN Red List.",
		],
		sources: [
			{
				title: "Bogong moth plague in Canberra",
				publisher: "Seven Nightly News, 1988, National Film and Sound Archive",
				url: "https://www.nfsa.gov.au/collection/item/bogong-moth-plague-in-canberra",
			},
			{
				title: "Australian moths are the first known insects to navigate by the stars",
				publisher: "Smithsonian Magazine",
				url: "https://www.smithsonianmag.com/smart-news/australian-moths-are-the-first-known-insects-to-navigate-by-the-stars-revealing-a-migratory-superpower-180986857/",
			},
			{
				title: "The Australian Bogong moth Agrotis infusa: a long-distance nocturnal navigator",
				publisher: "Warrant and others, Frontiers in Behavioral Neuroscience, 2016",
				url: "https://www.frontiersin.org/journals/behavioral-neuroscience/articles/10.3389/fnbeh.2016.00077/full",
			},
			{
				title: "Ngunnawal Country",
				publisher: "National Capital Authority",
				url: "https://www.nca.gov.au/sites/default/files/1%20NgunnawalCountry.pdf",
			},
			{
				title: "Bogong moth",
				publisher: "Alpine Resorts Victoria",
				url: "https://www.alpineresorts.vic.gov.au/the-resorts/environment/threatened-species-management/bogong-moth",
			},
			{ title: "Bogong moth", publisher: "Wikipedia", url: "https://en.wikipedia.org/wiki/Bogong_moth" },
		],
	},
	[DiscoveryType.BurningAirman]: {
		title: "The burning airman",
		overview: "In 1940 an RAAF bomber crashed on a hill near Canberra Airport, and all ten people on board died. The Air "
			+ "Disaster Memorial now stands there in the Fairbairn Pines, and a local legend tells of a burning airman who "
			+ "chased a teenager from the forest.",
		paragraphs: [
			"On 13 August 1940 an RAAF Lockheed Hudson crashed on a hill near what is now Canberra Airport, and all ten "
			+ "people on board died. The Air Disaster Memorial, a granite stone with a bronze plaque, marks the spot, reached "
			+ "on foot through the Fairbairn Pine Plantation.",
			"One story told about the site is of a teenager who fled the forest screaming, saying an airman on fire had "
			+ "followed her. Others tell of the sound of a phantom plane.",
			"The ghost author J.G. Montgomery, who collected these stories, says many of them are simply urban legends. The "
			+ "figure in the shelter comes from that local legend. It is not any of the people who were on board, and it "
			+ "wears no name or insignia.",
		],
		sources: [
			{
				title: "Air Disaster Memorial",
				publisher: "National Capital Authority",
				url: "https://www.nca.gov.au/attractions/air-disaster-memorial",
			},
			{
				title: "Capital haunts",
				publisher: "Tim the Yowie Man, Traveller, 12 October 2012",
				url: "https://www.smh.com.au/traveller/travel-news/capital-haunts-20121012-27ip8.html",
			},
			{
				title: "The Air Disaster Memorial has a dark history",
				publisher: "Region Canberra",
				url: "https://region.com.au/the-air-disaster-memorial-has-a-dark-history-with-vehicles/427400/",
			},
		],
	},
	[DiscoveryType.Yowie]: {
		title: "The Brindabella Yowie",
		overview: "The Yowie is Australia's hairy, ape-like folk creature, said to walk upright through the bush. A Canberra "
			+ "writer says he saw one at Mount Franklin in the Brindabellas in 1994, but no bones, bodies or other proof "
			+ "have ever been found.",
		paragraphs: [
			"Tim the Yowie Man, a Canberra writer, says he saw a Yowie at Mount Franklin in the Brindabellas in 1994. In "
			+ "August 2000, the Canberra bushwalker Steve Piper filmed what he said was an unknown creature walking upright "
			+ "in the same mountains.",
			"Stories describe the Yowie as a hairy, ape-like creature that walks upright. Its reported footprints are far "
			+ "larger than a human's, but they disagree with one another in shape and even in the number of toes.",
			"Canberra archivist Graham Joyner gathered 29 early printed reports of a hairy 'Yahoo', from 1842 to 1935. The "
			+ "Australian National Dictionary Centre gives more than one possible origin for the name 'yowie': the "
			+ "Yuwaalaraay word 'yuwi', a dream spirit, or 'yahoo'.",
			"No bones, bodies or other physical proof that the Yowie exists have ever been found. It lives on as folklore, "
			+ "and as a good reason to keep your light close on a dark trail.",
		],
		sources: [
			{
				title: "Meanings and origins of Australian words: Y",
				publisher: "Australian National Dictionary Centre",
				url: "https://slll.cass.anu.edu.au/centres/andc/meanings-origins/y",
			},
			{
				title: "Yowie investigator claims to have found nests around Eden",
				publisher: "Region Canberra",
				url: "https://region.com.au/yowie-investigator-claims-to-have-found-nests-around-eden/746750/",
			},
			{ title: "What is a Yowie?", publisher: "SBS News", url: "https://www.sbs.com.au/news/what-is-a-yowie" },
			{ title: "Yowie", publisher: "Wikipedia", url: "https://en.wikipedia.org/wiki/Yowie" },
			{ title: "Tim the Yowie Man", publisher: "Wikipedia", url: "https://en.wikipedia.org/wiki/Tim_the_Yowie_Man" },
		],
	},
};

export function shelterStory(type: DiscoveryType): ShelterStory | undefined {
	return stories[type];
}
