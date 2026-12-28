import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { defaultComfort, useComfortStore } from "@/comfort/comfortStore";
import { MotionPreference } from "@/types/MotionPreference";
import { ComfortSettings } from "./ComfortSettings";

function renderSettings(): void {
	render(<MemoryRouter><ComfortSettings /></MemoryRouter>);
}

describe("ComfortSettings", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
		useComfortStore.setState(defaultComfort);
	});

	it("follows the system's motion setting until the visitor chooses", async () => {
		renderSettings();
		expect(screen.getByRole("radio", { name: "Follow my system" })).toBeChecked();

		await user.click(screen.getByRole("radio", { name: "Reduced" }));

		await waitFor(() => expect(useComfortStore.getState().motion).toBe(MotionPreference.Reduced));
		expect(screen.getByRole("group", { name: "Motion" })).toHaveAccessibleDescription(/slows the sway/);
	});

	it("keeps startling scenes on until switched off", async () => {
		renderSettings();
		const startling = screen.getByRole("checkbox", { name: "Startling scenes" });
		expect(startling).toBeChecked();

		await user.click(startling);

		await waitFor(() => expect(useComfortStore.getState().startlingScenes).toBe(false));
	});

	it("keeps cards until closed when asked", async () => {
		renderSettings();

		await user.click(screen.getByRole("checkbox", { name: "Keep cards until closed" }));

		await waitFor(() => expect(useComfortStore.getState().cardsStay).toBe(true));
	});

	it("turns on easy movement, then offers to stop when eyes appear", async () => {
		renderSettings();
		expect(screen.queryByRole("checkbox", { name: "Stop when eyes appear" })).not.toBeInTheDocument();

		await user.click(screen.getByRole("checkbox", { name: "Easy movement" }));

		await waitFor(() => expect(useComfortStore.getState().easyMovement).toBe(true));
		await user.click(await screen.findByRole("checkbox", { name: "Stop when eyes appear" }));
		await waitFor(() => expect(useComfortStore.getState().stopForEyes).toBe(true));
	});

	it("describes what each setting does", () => {
		renderSettings();

		expect(screen.getByRole("checkbox", { name: "Easy movement" })).toHaveAccessibleDescription(/single presses/);
	});

	it("puts every setting back to its default, and tells screen readers", async () => {
		useComfortStore.setState({ ...defaultComfort, motion: MotionPreference.Reduced, startlingScenes: false, easyMovement: true });
		renderSettings();

		await user.click(screen.getByRole("button", { name: "Reset to defaults" }));

		await waitFor(() => expect(useComfortStore.getState()).toMatchObject(defaultComfort));
		expect(screen.getByRole("status")).toHaveTextContent("Comfort settings are back to their defaults.");
		expect(screen.getByRole("radio", { name: "Follow my system" })).toBeChecked();
	});

	it("is unavailable while every setting is at its default, but keeps focus", async () => {
		useComfortStore.setState({ ...defaultComfort, cardsStay: true });
		renderSettings();
		const reset = screen.getByRole("button", { name: "Reset to defaults" });
		expect(reset).toHaveAttribute("aria-disabled", "false");

		reset.focus();
		await user.keyboard("{Enter}");

		await waitFor(() => expect(reset).toHaveAttribute("aria-disabled", "true"));
		expect(reset).toHaveFocus();
	});

	it("becomes available again once a setting is changed", async () => {
		renderSettings();
		const reset = screen.getByRole("button", { name: "Reset to defaults" });
		expect(reset).toHaveAttribute("aria-disabled", "true");

		await user.click(screen.getByRole("checkbox", { name: "Keep cards until closed" }));

		await waitFor(() => expect(reset).toHaveAttribute("aria-disabled", "false"));
	});

	it("links to the accessibility page", () => {
		renderSettings();

		expect(screen.getByRole("link", { name: "About accessibility" })).toHaveAttribute("href", "/accessibility");
	});
});
