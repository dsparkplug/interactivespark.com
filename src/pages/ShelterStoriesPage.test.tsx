// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { indexedRobots, pageUrl, shelterStoriesPage } from "@/content/pageMeta";
import { useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { memoryStorage } from "../test/storage";
import { ShelterStoriesPage } from "./ShelterStoriesPage";

function renderPage(entry = ""): void {
	const routes = [{ path: shelterStoriesPage.path, element: <ShelterStoriesPage /> }];
	render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [`${shelterStoriesPage.path}${entry}`] })} />);
}

function storyHeading(name: string): HTMLElement {
	return screen.getByRole("heading", { name, hidden: true });
}

describe("ShelterStoriesPage", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		vi.stubGlobal("localStorage", memoryStorage());
		useDiscoveryTallyStore.getState().clear();
	});

	it("tells why there is a bus shelter in the forest, and that the stories are still to find, before any is found", () => {
		renderPage();

		expect(screen.getByRole("heading", { name: "Why is there a bus shelter in the forest?" })).toBeVisible();
		expect(screen.getByText("Four shelter stories are out there in the forest.")).toBeInTheDocument();
	});

	it("keeps every story on the page but folds away those not yet found, so search engines read them and visitors are not spoiled", () => {
		renderPage();

		expect(storyHeading("The Brindabella Yowie")).not.toBeVisible();
		expect(storyHeading("The Bogong moths")).not.toBeVisible();
		expect(screen.getAllByText("Still out there in the forest. Open to read it anyway.")).toHaveLength(4);
	});

	it("opens the stories of the scenes the visitor has found, and leaves the rest folded", () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Yowie);

		renderPage();

		expect(storyHeading("The Brindabella Yowie")).toBeVisible();
		expect(storyHeading("The Bogong moths")).not.toBeVisible();
		expect(screen.getByText("Three more shelter stories are still out there in the forest.")).toBeInTheDocument();
	});

	it("unfolds a story the visitor chooses to read before finding it", async () => {
		renderPage();

		const [summary] = screen.getAllByText("Still out there in the forest. Open to read it anyway.");
		if (!summary)
			throw new Error("No story is folded.");
		await user.click(summary);

		await waitFor(() => expect(summary.parentElement).toHaveAttribute("open"));
	});

	it("unfolds the story a link points to", async () => {
		Element.prototype.scrollIntoView = vi.fn();
		onTestFinished(() => void Reflect.deleteProperty(Element.prototype, "scrollIntoView"));

		renderPage(`#${DiscoveryType.Yowie}`);

		await waitFor(() => expect(storyHeading("The Brindabella Yowie")).toBeVisible());
	});

	it("shows the stories when a truncated link leaves a fragment that is not valid percent-encoding", () => {
		renderPage("#%E0%A4");

		expect(screen.getByRole("heading", { level: 1, name: shelterStoriesPage.name })).toBeInTheDocument();
	});

	it("opens every story with ?all, whatever the visitor has found", () => {
		renderPage("?all");

		expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(5);
		expect(screen.queryByText(/still out there/i)).not.toBeInTheDocument();
	});

	it("gives search engines its own address", () => {
		renderPage();

		expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", indexedRobots);
		expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute("href", pageUrl(shelterStoriesPage.path));
	});
});
