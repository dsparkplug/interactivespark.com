// A page with a path is listed for search engines; one without, such as the not-found page, is not.
export interface PageMeta {
	title: string;
	description: string;
	path?: string;
}

// The name heads the page and its breadcrumb; the title, written for search results, can say more. The parent is the
// page above it in the breadcrumb trail, below the forest.
export interface IndexedPageMeta extends PageMeta {
	name: string;
	path: string;
	parent?: IndexedPageMeta;
	previewImage?: PreviewImage;
}

// A link preview image, 1200 by 630 pixels, served from public/.
export interface PreviewImage {
	path: string;
	alt: string;
}
