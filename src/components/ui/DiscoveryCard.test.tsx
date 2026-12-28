import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shelterStoriesPage } from "@/content/pageMeta";
import { forestElementId } from "@/experience/forestElementId";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { DiscoveryType } from "@/experience/types/Discovery";
import { CornerPanel } from "./CornerPanel";
import { DiscoveryCard } from "./DiscoveryCard";

const note = "Koalas have fingerprints remarkably similar to ours.";

describe("DiscoveryCard", () => {
	beforeEach(() => {
		useExperienceUiStore.getState().reset();
	});

	it("shows nothing until a discovery is revealed", () => {
		const { container } = render(<DiscoveryCard />);

		expect(container).toBeEmptyDOMElement();
	});

	it("names the discovery and shows its note and icon", () => {
		const { container } = render(<DiscoveryCard />);

		act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3));

		expect(screen.getByText("a koala")).toBeInTheDocument();
		expect(screen.getByText(note)).toBeInTheDocument();
		expect(container.querySelector("svg")).toBeInTheDocument();
	});

	it("leaves the reading to the live region by hiding itself from assistive technology", () => {
		const { container } = render(<DiscoveryCard />);

		act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3));

		expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
	});

	it("goes away by itself once its time is up", () => {
		vi.useFakeTimers();
		render(<DiscoveryCard />);
		act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3));

		act(() => {
			vi.advanceTimersByTime(3000);
		});

		expect(screen.queryByText(note)).not.toBeInTheDocument();
	});

	it("stays past its time while it is held", () => {
		vi.useFakeTimers();
		render(<DiscoveryCard />);
		act(() => {
			useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3);
			useExperienceUiStore.getState().holdDiscoveryCard(true);
		});

		act(() => {
			vi.advanceTimersByTime(60_000);
		});

		expect(screen.getByText(note)).toBeInTheDocument();
	});

	it("gives the visitor its full time again once it is released", () => {
		vi.useFakeTimers();
		render(<DiscoveryCard />);
		act(() => {
			useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3);
			useExperienceUiStore.getState().holdDiscoveryCard(true);
		});
		act(() => {
			vi.advanceTimersByTime(10_000);
		});

		act(() => useExperienceUiStore.getState().holdDiscoveryCard(false));
		act(() => {
			vi.advanceTimersByTime(2999);
		});
		expect(screen.getByText(note)).toBeInTheDocument();

		act(() => {
			vi.advanceTimersByTime(1);
		});
		expect(screen.queryByText(note)).not.toBeInTheDocument();
	});

	it("starts its time again when a second discovery replaces it", () => {
		vi.useFakeTimers();
		render(<DiscoveryCard />);
		act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3));
		act(() => {
			vi.advanceTimersByTime(2000);
		});

		act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Wombat, note, 3));
		act(() => {
			vi.advanceTimersByTime(2000);
		});

		expect(screen.getByText("a common wombat")).toBeInTheDocument();
	});

	describe("for a bus shelter scene", () => {
		const overview = "A story about a shelter.";

		it("links to the scene's full story in a new tab, and says so", () => {
			render(<DiscoveryCard />);

			act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Yowie, overview, 20));

			const link = screen.getByRole("link", { name: "Read the full story (opens in a new tab)" });
			expect(link).toHaveAttribute("href", `${shelterStoriesPage.path}#${DiscoveryType.Yowie}`);
			expect(link).toHaveAttribute("target", "_blank");
		});

		it("is closed at once by its close button", () => {
			render(<DiscoveryCard />);
			act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Yowie, overview, 20));

			fireEvent.click(screen.getByRole("button", { name: "Close" }));

			expect(screen.queryByText(overview)).not.toBeInTheDocument();
		});

		it("stays while the pointer is over it, and gives its full time again once the pointer leaves", () => {
			vi.useFakeTimers();
			render(<DiscoveryCard />);
			act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Yowie, overview, 20));
			const card = screen.getByRole("region", { name: "The Brindabella Yowie" });

			fireEvent.pointerEnter(card);
			act(() => {
				vi.advanceTimersByTime(60_000);
			});
			const stayed = screen.queryByText(overview) !== null;
			fireEvent.pointerLeave(card);
			act(() => {
				vi.advanceTimersByTime(19_999);
			});

			expect(stayed).toBe(true);
			expect(screen.getByText(overview)).toBeInTheDocument();
		});

		it("can be reached by assistive technology, as it holds a link and a button", () => {
			const { container } = render(<DiscoveryCard />);

			act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Yowie, overview, 20));

			expect(container.firstElementChild).not.toHaveAttribute("aria-hidden");
		});
	});

	describe("that the visitor asked to keep", () => {
		function showKept(): void {
			act(() => useExperienceUiStore.getState().showDiscoveryCard(DiscoveryType.Koala, note, 3, true));
		}

		it("stays past its time", () => {
			vi.useFakeTimers();
			render(<DiscoveryCard />);
			showKept();

			act(() => {
				vi.advanceTimersByTime(60_000);
			});

			expect(screen.getByText(note)).toBeInTheDocument();
		});

		it("can be reached by assistive technology and closed with its button", () => {
			render(<DiscoveryCard />);
			showKept();
			const card = screen.getByRole("region", { name: "Koala" });

			fireEvent.click(screen.getByRole("button", { name: "Close" }));

			expect(card).not.toBeInTheDocument();
		});

		it("closes on Escape", () => {
			render(<DiscoveryCard />);
			showKept();

			fireEvent.keyDown(document, { key: "Escape" });

			expect(screen.queryByText(note)).not.toBeInTheDocument();
		});

		it.each(["before", "after"])("lets Escape close a panel opened %s it first", async (order) => {
			const user = userEvent.setup();
			render(<><DiscoveryCard /><CornerPanel label="Comfort">Choices</CornerPanel></>);
			const button = screen.getByRole("button", { name: "Comfort" });
			if (order === "after")
				showKept();
			await user.click(button);
			if (order === "before")
				showKept();

			await user.keyboard("{Escape}");
			const afterOne = { panel: button.getAttribute("aria-expanded"), card: screen.queryByText(note) !== null };
			await user.keyboard("{Escape}");

			expect(afterOne).toEqual({ panel: "false", card: true });
			expect(screen.queryByText(note)).not.toBeInTheDocument();
		});

		it("hands focus back to the forest when closed from the keyboard", () => {
			const forest = document.createElement("section");
			forest.id = forestElementId;
			forest.tabIndex = 0;
			document.body.append(forest);
			render(<DiscoveryCard />);
			showKept();
			screen.getByRole("button", { name: "Close" }).focus();

			fireEvent.keyDown(document, { key: "Escape" });

			expect(forest).toHaveFocus();
			forest.remove();
		});
	});
});
