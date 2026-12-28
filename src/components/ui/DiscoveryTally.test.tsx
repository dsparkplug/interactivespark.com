import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { discoveryLabel } from "@/content/discoveryLabels";
import { useDiscoveryTallyStore } from "@/experience/state/discoveryTallyStore";
import { useRecentCardsStore } from "@/experience/state/recentCardsStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { memoryStorage } from "../../test/storage";
import { DiscoveryIcon } from "./DiscoveryIcon";
import { DiscoveryTally } from "./DiscoveryTally";

function recordTimes(type: DiscoveryType, times: number): void {
	for (let i = 0; i < times; i++)
		useDiscoveryTallyStore.getState().record(type);
}

// jsdom does no layout, so the tally is given a width and each item and the more button a fixed width.
function layOut(rowWidth: number, itemWidth: number): void {
	vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(rowWidth);
	vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(itemWidth);
}

describe("DiscoveryTally", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		vi.stubGlobal("localStorage", memoryStorage());
		useDiscoveryTallyStore.getState().clear();
		useRecentCardsStore.getState().clear();
	});

	it("shows nothing until something has been found", () => {
		render(<DiscoveryTally visible />);

		expect(screen.queryByRole("list", { name: "Discoveries found" })).not.toBeInTheDocument();
	});

	it("lists the types found with the largest count first, each labelled with its count", () => {
		recordTimes(DiscoveryType.Koala, 1);
		recordTimes(DiscoveryType.Wombat, 2);
		recordTimes(DiscoveryType.Kangaroo, 1);

		render(<DiscoveryTally visible />);

		const list = screen.getByRole("list", { name: "Discoveries found" });
		const items = within(list).getAllByRole("listitem").map((item) => item.textContent);
		expect(items).toEqual(["Wombat: 2", "Kangaroo: 1", "Koala: 1"]);
	});

	it("names each type for its hover tooltip", () => {
		recordTimes(DiscoveryType.Frogmouth, 1);

		render(<DiscoveryTally visible />);

		const list = screen.getByRole("list", { name: "Discoveries found" });
		expect(within(list).getByRole("listitem")).toHaveAttribute("data-label", "Tawny frogmouth");
	});

	it("is hidden from view and from assistive technology while not visible", () => {
		recordTimes(DiscoveryType.Koala, 1);

		render(<DiscoveryTally visible={false} />);

		expect(screen.queryByRole("list", { name: "Discoveries found" })).not.toBeInTheDocument();
		expect(document.querySelector("[data-visible]")).toHaveAttribute("data-visible", "false");
	});

	it("keeps its buttons out of the tab order while not visible", () => {
		recordTimes(DiscoveryType.Koala, 1);

		render(<DiscoveryTally visible={false} />);

		const more = screen.getByRole("button", { name: "Show all discoveries", hidden: true });
		expect(more.closest("[inert]")).not.toBeNull();
	});

	it("can be reached with the keyboard while visible", () => {
		recordTimes(DiscoveryType.Koala, 1);

		render(<DiscoveryTally visible />);

		expect(screen.getByRole("button", { name: "Show all discoveries" }).closest("[inert]")).toBeNull();
	});

	it("needs no more button while every type fits", () => {
		layOut(200, 40);
		recordTimes(DiscoveryType.Koala, 1);
		recordTimes(DiscoveryType.Wombat, 1);

		render(<DiscoveryTally visible />);

		expect(screen.getByRole("button", { name: "Show all discoveries" })).toHaveAttribute("data-needed", "false");
		expect(document.querySelectorAll("[data-overflow='true']")).toHaveLength(0);
	});

	it("keeps the largest counts that fit and offers the rest behind the more button", () => {
		layOut(100, 30);
		recordTimes(DiscoveryType.Koala, 1);
		recordTimes(DiscoveryType.Wombat, 3);
		recordTimes(DiscoveryType.Echidna, 2);
		recordTimes(DiscoveryType.Possum, 1);

		render(<DiscoveryTally visible />);

		const shown = Array.from(document.querySelectorAll("[data-overflow='false']"), (item) => item.getAttribute("data-label"));
		expect(shown).toEqual(["Wombat", "Echidna"]);
		expect(screen.getByRole("button", { name: "Show all discoveries" })).toHaveAttribute("data-needed", "true");
	});

	it("always shows the top count, however narrow the space", () => {
		layOut(10, 30);
		recordTimes(DiscoveryType.Koala, 1);
		recordTimes(DiscoveryType.Wombat, 2);

		render(<DiscoveryTally visible />);

		const shown = Array.from(document.querySelectorAll("[data-overflow='false']"), (item) => item.getAttribute("data-label"));
		expect(shown).toEqual(["Wombat"]);
	});

	it("opens a panel listing every discovery with its name and count", async () => {
		recordTimes(DiscoveryType.Lyrebird, 2);
		recordTimes(DiscoveryType.Tent, 1);
		render(<DiscoveryTally visible />);

		await user.click(screen.getByRole("button", { name: "Show all discoveries" }));

		const panel = await screen.findByRole("region", { name: "All discoveries" });
		expect(within(panel).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Lyrebird2", "Campsite1"]);
	});

	it("offers this visit's recent cards with a button of their own", () => {
		layOut(1000, 40);
		recordTimes(DiscoveryType.Koala, 1);
		useRecentCardsStore.getState().record(DiscoveryType.Koala, "Koalas sleep most of the day.");

		render(<DiscoveryTally visible />);

		expect(screen.getByRole("button", { name: "Show recent cards" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Show all discoveries" })).toHaveAttribute("data-needed", "false");
	});

	it("shows no recent cards button before anything is found this visit", () => {
		recordTimes(DiscoveryType.Koala, 1);

		render(<DiscoveryTally visible />);

		expect(screen.queryByRole("button", { name: "Show recent cards" })).not.toBeInTheDocument();
	});

	it("shows the recent cards newest first, linking a shelter scene to its story, apart from the counts", async () => {
		recordTimes(DiscoveryType.Koala, 1);
		recordTimes(DiscoveryType.BogongMoths, 1);
		useRecentCardsStore.getState().record(DiscoveryType.Koala, "Koalas sleep most of the day.");
		useRecentCardsStore.getState().record(DiscoveryType.BogongMoths, "The moths rest here on their way south.");
		render(<DiscoveryTally visible />);

		await user.click(screen.getByRole("button", { name: "Show recent cards" }));

		const recent = await screen.findByRole("region", { name: "Recent cards" });
		const entries = within(recent).getAllByRole("listitem");
		expect(entries.map((entry) => entry.textContent)).toEqual([
			expect.stringContaining("The moths rest here on their way south."),
			expect.stringContaining("Koalas sleep most of the day."),
		]);
		expect(within(recent).getByRole("link", { name: "Read the full story (opens in a new tab)" })).toBeInTheDocument();
		expect(screen.queryByRole("region", { name: "All discoveries" })).not.toBeInTheDocument();
	});

	it("formats large counts with separators", () => {
		useDiscoveryTallyStore.setState({ counts: { [DiscoveryType.Cockatoo]: 12_345 } });

		render(<DiscoveryTally visible />);

		expect(within(screen.getByRole("list", { name: "Discoveries found" })).getByRole("listitem")).toHaveTextContent("Cockatoo: 12,345");
	});

	it("has an icon and a label for every discovery type", () => {
		for (const type of Object.values(DiscoveryType)) {
			const { container, unmount } = render(<DiscoveryIcon type={type} />);

			expect(container.querySelector("svg")?.childElementCount).toBeGreaterThan(0);
			expect(discoveryLabel(type)).not.toBe("");
			unmount();
		}
	});
});
