import { renderToStaticMarkup } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import { indexedPages, siteUrl } from "@/content/pageMeta";
import { structuredData } from "@/content/structuredData";
import { pageRoutes } from "./routes";

// The site shell's music and theme controls show what the visitor's browser has saved, so only the page itself is
// prerendered. The client renders the whole site in its place.
const handler = createStaticHandler([{ children: pageRoutes }]);

export async function renderRoute(path: string): Promise<string> {
	const context = await handler.query(new Request(`${siteUrl}${path}`));
	if (context instanceof Response)
		throw new Error(`Prerendering ${path} gave a response with status ${context.status} rather than a page.`);

	const router = createStaticRouter(handler.dataRoutes, context);
	return renderToStaticMarkup(<StaticRouterProvider router={router} context={context} hydrate={false} />);
}

// Serialised here because the build's own copies of the page objects are not the ones this bundle compares against.
export function structuredDataFor(path: string): string {
	const page = indexedPages.find((candidate) => candidate.path === path);
	if (!page)
		throw new Error(`No indexed page has the path ${path}, so it has no structured data.`);

	return JSON.stringify(structuredData(page));
}
