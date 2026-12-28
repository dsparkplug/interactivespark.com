import type { IndexedPageMeta, PageMeta, PreviewImage } from "../types/PageMeta.ts";

export const siteUrl = "https://interactivespark.com";

export const siteName = "Interactive Spark";

function pageTitle(name: string): string {
	return `${name} | ${siteName}`;
}

// What a listed page asks of search engines: that they may show its images large, as in Google Discover. index.html
// carries it, and an unlisted page replaces it with noindex.
export const indexedRobots = "max-image-preview:large";

// The capture of the forest that every page shows in a link preview unless it has its own.
export const defaultPreviewImage: PreviewImage = {
	path: "/og-image.jpg",
	alt: "A glowing spark on a forest trail at night, lighting up a kangaroo beside the path.",
};

interface ContentPageOptions {
	parent?: IndexedPageMeta;
	searchTitle?: string;
	previewImage?: PreviewImage;
}

function contentPage(name: string, path: string, description: string, options: ContentPageOptions = {}): IndexedPageMeta {
	const { parent, searchTitle, previewImage } = options;
	return { name, title: pageTitle(searchTitle ?? name), description, path, parent, previewImage };
}

export const homePage: IndexedPageMeta = {
	name: "Forest",
	title: `${siteName}: A Night Ride in the Australian Bush`,
	description: "Guide a small warm light through a dark Australian eucalypt forest at night. Move to travel, pause to see what the light reveals.",
	path: "/",
};

export const aboutPage = contentPage(
	"About",
	"/about",
	"Who made Interactive Spark, why it is a spark in the Australian bush, and how the forest is built with React, Three.js and WebGPU.",
	{ searchTitle: "About: A WebGPU Night Forest" },
);

export const forestLifePage = contentPage(
	"Forest Life",
	"/forest-life",
	"Kangaroos, gliders, lyrebirds and ghost fungus: the animals, plants and fungi of a night forest in the bush around "
	+ "Canberra, and why each belongs there.",
	{
		parent: aboutPage,
		searchTitle: "Night Animals and Plants of the ACT",
		previewImage: {
			path: "/og-forest-life.jpg",
			alt: "Forest Life: photos of an eastern grey kangaroo, an echidna, a garden orb-weaver in its web and ghost fungus.",
		},
	},
);

export const creditsPage = contentPage(
	"Credits",
	"/credits",
	"The models, textures and music that Interactive Spark's night forest is built from, with their authors and licences.",
	{ parent: aboutPage },
);

export const privacyPage = contentPage(
	"Privacy",
	"/privacy",
	"Interactive Spark has no advertising and no tracking cookies, and it never stores your IP address. This is the little it records.",
	{ parent: aboutPage },
);

export const contactPage = contentPage(
	"Contact",
	"/contact",
	"Send a message to Dave Sparks, who made Interactive Spark. No name or email address is needed.",
	{ parent: aboutPage },
);

export const accessibilityPage = contentPage(
	"Accessibility",
	"/accessibility",
	"How to explore Interactive Spark's night forest with a keyboard, a screen reader, single presses or less motion, what is "
	+ "still hard, and how to report a barrier.",
	{ parent: aboutPage },
);

export const shelterStoriesPage = contentPage(
	"Bus Shelter Stories",
	"/bus-shelter-stories",
	"The Canberra stories behind the bus shelters hidden in Interactive Spark's night forest.",
	{
		parent: aboutPage,
		searchTitle: "Canberra Bus Shelter Stories",
		previewImage: {
			path: "/og-bus-shelter-stories.jpg",
			alt: "Bus Shelter Stories: a Yowie hunched on the bench of a round concrete bus shelter, lit by a spark on a forest trail at night.",
		},
	},
);

export const notFoundPage: PageMeta = {
	title: pageTitle("Off the Trail"),
	description: homePage.description,
};

export const errorPage: PageMeta = {
	title: pageTitle("Lost in the Dark"),
	description: homePage.description,
};

export const indexedPages: IndexedPageMeta[] = [
	homePage,
	aboutPage,
	forestLifePage,
	shelterStoriesPage,
	creditsPage,
	privacyPage,
	contactPage,
	accessibilityPage,
];

export function pageUrl(path: string): string {
	return `${siteUrl}${path}`;
}

// From the forest down to the page itself.
export function breadcrumbTrail(page: IndexedPageMeta): IndexedPageMeta[] {
	const trail: IndexedPageMeta[] = [];
	for (let current: IndexedPageMeta | undefined = page; current; current = current.parent)
		trail.unshift(current);
	return page === homePage ? trail : [homePage, ...trail];
}
