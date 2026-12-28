import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter, type RouteObject, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { analytics } from "@/analytics/analytics";
import { licenceUrls } from "@/content/credits";
import { forestLifeFacts } from "@/content/discoveryNotes";
import { forestLife, forestLifeGroupTitles } from "@/content/forestLife";
import { homePage, indexedPages, indexedRobots, pageUrl } from "@/content/pageMeta";
import { useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { useRecentCardsStore } from "@/experience/state/recentCardsStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { useMusicStore } from "@/music/musicStore";
import { AnalyticsEventName } from "@/types/Analytics";
import { ForestLifeGroup } from "@/types/ForestLife";
import { memoryStorage } from "../test/storage";
import { handoverTrack } from "../test/tracks";
import { routes } from "./routes";

vi.mock("@/contact/turnstile", () => ({
	loadTurnstile: () => new Promise(() => undefined),
}));

vi.mock("@/experience/InteractiveForest", () => ({
	default: () => <section data-testid="forest" />,
}));

function renderAt(path: string, routeTree: RouteObject[] = routes): void {
	const router = createMemoryRouter(routeTree, { initialEntries: [path] });
	render(<RouterProvider router={router} />);
}

function BrokenPage(): never {
	throw new Error("The trail collapsed.");
}

const [shell] = routes;
const brokenRouteTree: RouteObject[] = [{
	element: shell?.element,
	errorElement: shell?.errorElement,
	children: [{ path: "broken", element: <BrokenPage /> }],
}];

describe("routes", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		useExperienceUiStore.getState().reset();
		vi.stubGlobal("localStorage", memoryStorage());
		useDiscoveryTallyStore.getState().clear();
		useMusicStore.getState().reset();
	});

	it("shows the forest and the wordmark on the home page", async () => {
		renderAt("/");

		expect(await screen.findByTestId("forest")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "Interactive Spark" })).toBeInTheDocument();
	});

	it("shows the site version on a content page", async () => {
		renderAt("/credits");

		expect(await screen.findByText(`Version ${__SITE_VERSION__}`)).toBeInTheDocument();
	});

	it("leaves the site version off the home page", async () => {
		renderAt("/");

		await screen.findByTestId("forest");
		expect(screen.queryByText(/^Version /)).not.toBeInTheDocument();
	});

	it("shows the not-found page without the forest for an unknown path", async () => {
		renderAt("/nowhere");

		expect(await screen.findByRole("heading", { name: "Off the Trail" })).toBeInTheDocument();
		expect(screen.queryByTestId("forest")).not.toBeInTheDocument();
	});

	it("names the page in the document title", async () => {
		renderAt("/credits");

		await waitFor(() => expect(document.title).toBe("Credits | Interactive Spark"));
	});

	it.each(indexedPages)("serves the page listed for search engines at $path", async (page) => {
		renderAt(page.path);

		await waitFor(() => expect(document.title).toBe(page.title));
	});

	it("asks search engines not to index the not-found page, and withdraws that on leaving it", async () => {
		renderAt("/nowhere");
		await waitFor(() => expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex"));

		await user.click(await screen.findByRole("link", { name: "Back to the forest" }));

		await waitFor(() => expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", indexedRobots));
	});

	it("drops the canonical address on the not-found page, and restores it on leaving it", async () => {
		const canonical = document.createElement("link");
		canonical.rel = "canonical";
		document.head.append(canonical);
		onTestFinished(() => canonical.remove());
		renderAt("/nowhere");
		await waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')).toBeNull());

		await user.click(await screen.findByRole("link", { name: "Back to the forest" }));

		await waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute("href", pageUrl(homePage.path)));
	});

	it("returns to the forest from the not-found page", async () => {
		renderAt("/nowhere");

		await user.click(await screen.findByRole("link", { name: "Back to the forest" }));

		expect(await screen.findByTestId("forest")).toBeInTheDocument();
	});

	it("shows the error page with a way back when a page throws", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);

		renderAt("/broken", brokenRouteTree);

		expect(await screen.findByRole("heading", { name: "Lost in the Dark" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Back to the forest" })).toHaveAttribute("href", "/");
	});

	it("records the error that a page throws", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const track = vi.spyOn(analytics, "track");

		renderAt("/broken", brokenRouteTree);

		await waitFor(() => expect(track).toHaveBeenCalledWith(
			expect.objectContaining({ name: AnalyticsEventName.Error, detail: "The trail collapsed." }),
		));
	});

	it("credits every CC BY asset with a link to its licence", async () => {
		renderAt("/credits");

		expect(await screen.findByRole("heading", { name: "Credits" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Kangaroo" })).toHaveAttribute("href", "https://sketchfab.com/3d-models/cb181170e1134116a3b8773e199a72c4");
		expect(screen.getAllByRole("link", { name: "CC BY 4.0" }).length).toBeGreaterThanOrEqual(5);
	});

	it("says how each CC BY asset was modified, as its licence requires", async () => {
		renderAt("/credits");

		const licenceLinks = await screen.findAllByRole("link", { name: "CC BY 4.0" });

		for (const link of licenceLinks)
			expect(link.parentElement).toHaveTextContent(/Modified: .+\.$/);
	});

	it("credits the music, including how it was made", async () => {
		renderAt("/credits");

		expect(await screen.findByRole("heading", { name: "Music" })).toBeInTheDocument();
		expect(screen.getByText("Dave Sparks. Generated with Suno (Pro plan), 5 October 2026.")).toBeInTheDocument();
	});

	it("links each Spotify track to the track on Spotify", async () => {
		renderAt("/credits");

		const links = await screen.findAllByRole("link", { name: "Listen on Spotify" });

		expect(links.map((link) => link.getAttribute("href"))).toContain(`https://open.spotify.com/track/${handoverTrack().spotifyId}`);
	});

	it("links music sold on Bandcamp to its Bandcamp page", async () => {
		renderAt("/credits");

		const links = await screen.findAllByRole("link", { name: "Buy on Bandcamp" });

		expect(links.map((link) => link.getAttribute("href"))).toContain(handoverTrack().bandcamp.url);
	});

	it("links to the about page from the forest", async () => {
		renderAt("/");

		await user.click(await screen.findByRole("link", { name: "About" }));

		expect(await screen.findByRole("heading", { name: "About", level: 1 })).toBeInTheDocument();
	});

	it("links to the contact page from the forest", async () => {
		renderAt("/");

		const site = await screen.findByRole("navigation", { name: "Site" });
		await user.click(within(site).getByRole("link", { name: "Contact" }));

		expect(await screen.findByRole("heading", { name: "Contact", level: 1 })).toBeInTheDocument();
	});

	it("says what the forest is while it loads", async () => {
		renderAt("/");

		expect(await screen.findByText(/^A night ride through an Australian eucalypt forest near Canberra\./)).toBeInTheDocument();
	});

	it("ends a text page with links to the other pages, leaving out its own", async () => {
		renderAt("/contact");

		const links = await screen.findByRole("navigation", { name: "More about the site" });

		expect(within(links).getAllByRole("link").map((link) => link.textContent)).toEqual(["About this site", "Forest Life", "Back to the forest"]);
	});

	it("introduces the author and the technology on the about page", async () => {
		renderAt("/about");

		expect(await screen.findByRole("heading", { name: "Hello, I'm Dave" })).toBeInTheDocument();
		expect(screen.getByText("Three.js with WebGPU")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/dsparkplug");
		expect(screen.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/in/dave-sparks-5aa9124/");
		expect(screen.getByRole("link", { name: "playlist on Spotify" })).toHaveAttribute("href", "https://open.spotify.com/playlist/6dpIm63dUUj3jANbQV2wfu");
	});

	it("keeps a space between the credits link and the words after it on the about page", async () => {
		renderAt("/about");

		const link = await screen.findByRole("link", { name: "credits page" });

		expect(link.parentElement).toHaveTextContent("the credits page lists the sources.");
	});

	it("acknowledges the Ngunnawal people as the Traditional Custodians on the about page", async () => {
		renderAt("/about");

		const contents = await screen.findByRole("navigation", { name: "On this page" });

		expect(within(contents).getByRole("link", { name: "Acknowledgement of Country" })).toHaveAttribute("href", "#acknowledgement-of-country");
		expect(screen.getByText(/I acknowledge the Ngunnawal people as the\s+Traditional Custodians of this land/)).toBeInTheDocument();
	});

	it("lists every section of the about page at the top", async () => {
		renderAt("/about");

		const contents = await screen.findByRole("navigation", { name: "On this page" });

		expect(within(contents).getByRole("link", { name: "Music for the forest" })).toHaveAttribute("href", "#music");
		expect(screen.getByRole("heading", { name: "Music for the forest" })).toHaveAttribute("id", "music");
	});

	it("moves focus to a section chosen from the contents, so the keyboard carries on from there", async () => {
		const scrollIntoView = vi.fn();
		Element.prototype.scrollIntoView = scrollIntoView;
		onTestFinished(() => void Reflect.deleteProperty(Element.prototype, "scrollIntoView"));
		renderAt("/about");
		const contents = await screen.findByRole("navigation", { name: "On this page" });

		await user.click(within(contents).getByRole("link", { name: "Music for the forest" }));

		await waitFor(() => expect(screen.getByRole("heading", { name: "Music for the forest" })).toHaveFocus());
		expect(scrollIntoView).toHaveBeenCalled();
	});

	it.each([
		{ link: "Forest Life page", heading: "Forest Life" },
		{ link: "credits page", heading: "Credits" },
		{ link: "privacy page", heading: "Privacy" },
		{ link: "contact page", heading: "Contact" },
		{ link: "accessibility page", heading: "Accessibility" },
	])("links to the $heading page from the about page", async ({ link, heading }) => {
		renderAt("/about");

		await user.click(await screen.findByRole("link", { name: link }));

		expect(await screen.findByRole("heading", { name: heading, level: 1 })).toBeInTheDocument();
	});

	it.each(["/forest-life", "/credits", "/privacy", "/contact", "/accessibility"])("leads back to the about page from the top of %s", async (path) => {
		renderAt(path);

		const breadcrumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
		await user.click(within(breadcrumbs).getByRole("link", { name: "About" }));

		expect(await screen.findByRole("heading", { name: "About", level: 1 })).toBeInTheDocument();
	});

	it("leads back to the forest from the top of the about page", async () => {
		renderAt("/about");

		const breadcrumbs = await screen.findByRole("navigation", { name: "Breadcrumb" });
		await user.click(within(breadcrumbs).getByRole("link", { name: "Forest" }));

		expect(await screen.findByTestId("forest")).toBeInTheDocument();
	});

	it.each(["/forest-life", "/credits", "/privacy", "/accessibility"])("links back to the about page from %s", async (path) => {
		renderAt(path);

		await user.click(await screen.findByRole("link", { name: "About this site" }));

		expect(await screen.findByRole("heading", { name: "About", level: 1 })).toBeInTheDocument();
	});

	it("lists each group of forest life at the top of the Forest Life page, with a heading for each", async () => {
		renderAt("/forest-life");

		const contents = await screen.findByRole("navigation", { name: "On this page" });

		for (const group of Object.values(ForestLifeGroup)) {
			const title = forestLifeGroupTitles[group];
			expect(within(contents).getByRole("link", { name: title })).toHaveAttribute("href" );
			expect(screen.getByRole("heading", { name: title, level: 2 })).toHaveAttribute("id", group);
		}
	});

	it("describes and pictures every species on the Forest Life page", async () => {
		renderAt("/forest-life");

		await screen.findByRole("heading", { name: "Forest Life", level: 1 });

		for (const entry of forestLife) {
			const article = screen.getByRole("heading", { name: entry.name, level: 3 }).closest("article");
			if (!article)
				throw new Error(`${entry.name} has no article`);

			expect(within(article).getByText(entry.whyHere)).toBeInTheDocument();
			for (const fact of entry.discovery ? forestLifeFacts(entry.discovery) : [])
				expect(within(article).getByText(fact)).toBeInTheDocument();
			expect(within(article).getByRole("img", { name: (name) => name.startsWith(entry.name) })).toBeInTheDocument();
			const { credit } = entry.photo;
			if (!credit) {
				expect(within(article).getByText("Photo: Dave Sparks")).toBeInTheDocument();
				continue;
			}

			expect(within(article).getByRole("link", { name: credit.author })).toHaveAttribute("href", credit.url);
			expect(within(article).getByRole("link", { name: credit.licence })).toHaveAttribute("href", licenceUrls[credit.licence]);
		}
	});

	it("says where a Forest Life photo was taken, or that the place is hidden to protect a threatened species", async () => {
		renderAt("/forest-life");

		await screen.findByRole("heading", { name: "Forest Life", level: 1 });

		expect(screen.getByRole("img", { name: "Common brushtail possum. Photographed near Point Hut, ACT" })).toBeInTheDocument();
		expect(screen.getByRole("img", {
			name: "Rosenberg's goanna. Photographed in the ACT. Its exact location is hidden to protect the species.",
		})).toBeInTheDocument();
	});

	it("credits every Forest Life photo on the credits page", async () => {
		renderAt("/credits");

		await screen.findByRole("heading", { name: "Forest Life photos" });

		for (const { credit } of forestLife.map((entry) => entry.photo)) {
			if (credit)
				expect(screen.getAllByRole("link", { name: `Photo by ${credit.author}` }).map((link) => link.getAttribute("href"))).toContain(credit.url);
		}
	});

	it("describes the analytics, the music storage and the Spotify and Bandcamp cookies on the privacy page", async () => {
		renderAt("/privacy");

		expect(await screen.findByRole("heading", { name: "What the forest records" })).toBeInTheDocument();
		expect(screen.getByText("interactivespark-music")).toBeInTheDocument();
		expect(screen.getByText(/separate from the site's analytics/)).toHaveTextContent("Use Forget my discoveries to clear");
		expect(screen.getByRole("link", { name: "Spotify's privacy policy" })).toHaveAttribute("href", "https://www.spotify.com/legal/privacy-policy/");
		expect(screen.getByRole("link", { name: "Bandcamp's privacy policy" })).toHaveAttribute("href", "https://bandcamp.com/privacy");
	});

	it("forgets the visitor's discoveries from the privacy page", async () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Kangaroo);
		useRecentCardsStore.getState().record(DiscoveryType.Kangaroo, "A kangaroo note.");
		renderAt("/privacy");

		await user.click(await screen.findByRole("button", { name: "Forget my discoveries" }));

		await waitFor(() => expect(screen.getByText("Your discoveries have been forgotten.")).toHaveFocus());
		expect(useDiscoveryTallyStore.getState().counts).toEqual({});
		expect(useRecentCardsStore.getState().cards).toEqual([]);
		expect(screen.queryByRole("button", { name: "Forget my discoveries" })).not.toBeInTheDocument();
	});

	it("forgets the tunes the visitor has found from the privacy page, but keeps the volume", async () => {
		useMusicStore.getState().setVolume(0.3);
		useMusicStore.getState().trackFound();
		renderAt("/privacy");

		await user.click(await screen.findByRole("button", { name: "Forget my discoveries" }));

		expect(useMusicStore.getState()).toMatchObject({ foundTrackIds: [], volume: 0.3 });
	});

	it("offers to forget discoveries only when some have been recorded", async () => {
		renderAt("/privacy");

		await screen.findByRole("heading", { name: "Saved in your browser" });

		expect(screen.queryByRole("button", { name: "Forget my discoveries" })).not.toBeInTheDocument();
	});

	it("shows the tally in place of the hint once the visitor has moved", async () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Koala);
		useExperienceUiStore.getState().finishLoading();
		renderAt("/");
		await screen.findByTestId("forest");

		act(() => useExperienceUiStore.getState().dismissHint());

		expect(await screen.findByRole("list", { name: "Discoveries found" })).toHaveTextContent("Koala: 1");
	});

	it("hides the interaction hint after the first interaction", async () => {
		useExperienceUiStore.getState().finishLoading();
		renderAt("/");
		const hint = await screen.findByText("move · pause · explore");

		await user.pointer({ keys: "[MouseLeft]", target: await screen.findByTestId("forest") });

		await waitFor(() => expect(hint).toHaveAttribute("data-visible", "false"));
	});

	it("keeps the interaction hint when the loading screen is pressed", async () => {
		renderAt("/");
		const hint = await screen.findByText("move · pause · explore");

		await user.pointer({ keys: "[MouseLeft]", target: screen.getByRole("progressbar", { name: "Loading the forest" }) });
		act(() => useExperienceUiStore.getState().finishLoading());

		// The loading screen leaving proves the page has rendered since the press.
		await waitFor(() => expect(screen.queryByRole("progressbar", { name: "Loading the forest" })).not.toBeInTheDocument());
		expect(hint).toHaveAttribute("data-visible", "true");
	});

	it("shows the loading screen on the home page until the forest has loaded", async () => {
		renderAt("/");
		const splash = await screen.findByRole("progressbar", { name: "Loading the forest" });

		act(() => useExperienceUiStore.getState().finishLoading());

		await waitFor(() => expect(splash).toHaveAttribute("aria-valuenow", "100"));
		expect(screen.queryByRole("progressbar", { name: "Loading the forest" })).not.toBeInTheDocument();
	});

	it("announces discovery messages through a polite live region", async () => {
		renderAt("/");
		await screen.findByTestId("forest");

		useExperienceUiStore.getState().announce("A kangaroo watches from the dark.");

		expect(await screen.findByRole("status")).toHaveTextContent("A kangaroo watches from the dark.");
	});
});
