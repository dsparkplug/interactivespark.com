import type { ForestLifeEntry } from "@/types/ForestLife";
import type { IndexedPageMeta } from "@/types/PageMeta";
import type { JsonLd } from "@/types/StructuredData";
import { authorCopyright, authorGitHubUrl, authorLinkedInUrl, authorName } from "./author";
import { licenceUrls } from "./credits";
import { forestLife } from "./forestLife";
import {
	aboutPage,
	breadcrumbTrail,
	contactPage,
	defaultPreviewImage,
	forestLifePage,
	homePage,
	pageUrl,
	siteName,
	siteUrl,
} from "./pageMeta";

const language = "en-AU";
const websiteId = `${siteUrl}/#website`;
const authorId = `${siteUrl}/#author`;

const website: JsonLd = {
	"@type": "WebSite",
	"@id": websiteId,
	"name": siteName,
	"url": pageUrl(homePage.path),
	"description": homePage.description,
	"inLanguage": language,
	"author": { "@id": authorId },
};

const author: JsonLd = {
	"@type": "Person",
	"@id": authorId,
	"name": authorName,
	"url": pageUrl(aboutPage.path),
	"sameAs": [authorGitHubUrl, authorLinkedInUrl],
};

const forest: JsonLd = {
	"@type": "WebApplication",
	"name": siteName,
	"url": pageUrl(homePage.path),
	"description": homePage.description,
	"image": pageUrl(defaultPreviewImage.path),
	"inLanguage": language,
	"applicationCategory": "EntertainmentApplication",
	"operatingSystem": "Any",
	"browserRequirements": "Requires a browser with WebGPU or WebGL 2",
	"isAccessibleForFree": true,
	"offers": { "@type": "Offer", "price": "0", "priceCurrency": "AUD" },
	"creator": { "@id": authorId },
};

function breadcrumbList(page: IndexedPageMeta): JsonLd {
	return {
		"@type": "BreadcrumbList",
		"itemListElement": breadcrumbTrail(page).map((crumb, index) => ({
			"@type": "ListItem",
			"position": index + 1,
			"name": crumb.name,
			"item": pageUrl(crumb.path),
		})),
	};
}

// Google Images can show who took a photo and under what licence. The author's own photos carry the author's copyright instead.
function photoObject({ name, photo }: ForestLifeEntry): JsonLd {
	const { credit } = photo;
	const rights: JsonLd = credit
		? {
			"creator": { "@type": "Person", "name": credit.author },
			"creditText": credit.author,
			"license": licenceUrls[credit.licence],
			"acquireLicensePage": credit.url,
		}
		: { "creator": { "@id": authorId }, "creditText": authorName, "copyrightNotice": authorCopyright };
	return {
		"@type": "ImageObject",
		"contentUrl": new URL(photo.src, siteUrl).href,
		"name": name,
		"contentLocation": photo.location && { "@type": "Place", "name": photo.location },
		...rights,
	};
}

function pageExtras(page: IndexedPageMeta): JsonLd {
	if (page === aboutPage)
		return { "@type": "ProfilePage", "mainEntity": { "@id": authorId } };
	if (page === forestLifePage)
		return { "@type": "CollectionPage", "image": forestLife.map(photoObject) };
	if (page === contactPage)
		return { "@type": "ContactPage" };
	return { "@type": "WebPage" };
}

export function structuredData(page: IndexedPageMeta): JsonLd {
	if (page === homePage)
		return { "@context": "https://schema.org", "@graph": [website, author, forest] };

	const webPage: JsonLd = {
		"@id": pageUrl(page.path),
		"url": pageUrl(page.path),
		"name": page.title,
		"description": page.description,
		"inLanguage": language,
		"isPartOf": { "@id": websiteId },
		"breadcrumb": breadcrumbList(page),
		...pageExtras(page),
	};
	return { "@context": "https://schema.org", "@graph": [website, author, webPage] };
}
