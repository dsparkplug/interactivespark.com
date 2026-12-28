import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { forestElementId } from "@/experience/forestElementId";
import { useExperienceUiStore } from "@/experience/state/experienceUiStore";
import { HomeOverlay } from "./HomeOverlay";

function renderWithForest(): HTMLElement {
	const forest = document.createElement("section");
	forest.id = forestElementId;
	forest.tabIndex = 0;
	document.body.append(forest);
	render(<MemoryRouter><HomeOverlay /></MemoryRouter>);
	return forest;
}

describe("HomeOverlay", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		useExperienceUiStore.getState().reset();
		document.getElementById(forestElementId)?.remove();
	});

	it("shows the Ride button only while easy movement is on", () => {
		renderWithForest();

		expect(screen.queryByRole("button", { name: "Ride" })).not.toBeInTheDocument();
	});

	it("asks the forest to ride when clicked, and hands focus back to it so the arrow keys still steer", async () => {
		useExperienceUiStore.getState().setRideAvailable(true);
		const forest = renderWithForest();

		await user.click(screen.getByRole("button", { name: "Ride" }));

		await waitFor(() => expect(useExperienceUiStore.getState().rideRequest).toBe(true));
		expect(forest).toHaveFocus();
	});

	it("passes an arrow key pressed on the button on to the forest", async () => {
		useExperienceUiStore.getState().setRideAvailable(true);
		const forest = renderWithForest();
		const heard: string[] = [];
		forest.addEventListener("keydown", (event) => heard.push(event.key));
		screen.getByRole("button", { name: "Ride" }).focus();

		await user.keyboard("{ArrowLeft}");

		await waitFor(() => expect(heard).toContain("ArrowLeft"));
		expect(forest).toHaveFocus();
	});

	it("keeps focus on the button when pressed with Enter, so Enter can press it again", async () => {
		useExperienceUiStore.getState().setRideAvailable(true);
		renderWithForest();
		const button = screen.getByRole("button", { name: "Ride" });
		button.focus();

		await user.keyboard("{Enter}");

		await waitFor(() => expect(useExperienceUiStore.getState().rideRequest).toBe(true));
		expect(button).toHaveFocus();
	});

	it("keeps the comfort settings in a panel of their own, apart from the controls", async () => {
		renderWithForest();

		await user.click(screen.getByRole("button", { name: "Comfort" }));

		const comfort = await screen.findByRole("region", { name: "Comfort" });
		expect(comfort).toContainElement(screen.getByRole("checkbox", { name: "Easy movement" }));
		expect(screen.queryByRole("region", { name: "Controls" })).not.toBeInTheDocument();
	});

	it("passes the arrow keys on to the forest from the corner buttons too", async () => {
		const forest = renderWithForest();
		const heard: string[] = [];
		forest.addEventListener("keydown", (event) => heard.push(event.key));
		screen.getByRole("button", { name: "Comfort" }).focus();

		await user.keyboard("{ArrowUp}");

		await waitFor(() => expect(heard).toEqual(["ArrowUp"]));
		expect(forest).toHaveFocus();
	});

	it("leaves the arrow keys to radio buttons, which use them to choose", async () => {
		const forest = renderWithForest();
		await user.click(screen.getByRole("button", { name: "Comfort" }));
		const reduced = await screen.findByRole("radio", { name: "Follow my system" });
		reduced.focus();

		await user.keyboard("{ArrowRight}");

		await waitFor(() => expect(screen.getByRole("radio", { name: "Reduced" })).toHaveFocus());
		expect(forest).not.toHaveFocus();
	});

	it("keeps focus on a button that opens a panel", async () => {
		renderWithForest();
		const comfort = screen.getByRole("button", { name: "Comfort" });

		await user.click(comfort);

		await waitFor(() => expect(comfort).toHaveAttribute("aria-expanded", "true"));
		expect(comfort).toHaveFocus();
	});

	it("leaves the arrow keys to an open panel, so it can be scrolled", async () => {
		const forest = renderWithForest();
		await user.click(screen.getByRole("button", { name: "Comfort" }));

		await user.tab();
		const panel = screen.getByRole("region", { name: "Comfort" });
		await user.keyboard("{ArrowDown}");

		expect(panel).toHaveFocus();
		expect(forest).not.toHaveFocus();
	});
});
