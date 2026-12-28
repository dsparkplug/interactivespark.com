import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { startlingNote } from "@/content/controls";
import { stubMatchMedia } from "../../test/matchMedia";
import { ControlsGuide } from "./ControlsGuide";

describe("ControlsGuide", () => {
	let user: UserEvent;

	beforeEach(() => {
		user = userEvent.setup();
	});

	it("keeps the guide closed until the controls button is pressed", async () => {
		render(<ControlsGuide />);
		const toggle = screen.getByRole("button", { name: "Controls" });
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		expect(screen.queryByRole("region", { name: "Controls" })).not.toBeInTheDocument();

		await user.click(toggle);

		await waitFor(() => expect(screen.getByRole("region", { name: "Controls" })).toBeVisible());
		expect(screen.getByText("Hold the left button.")).toBeInTheDocument();
	});

	it("warns about the rare scene that puts the light out, and says where to switch it off", async () => {
		render(<ControlsGuide />);

		await user.click(screen.getByRole("button", { name: "Controls" }));

		expect(await screen.findByText(startlingNote)).toBeVisible();
	});

	it("starts on the touch controls on a touch screen", async () => {
		stubMatchMedia((query) => query === "(pointer: coarse)");
		render(<ControlsGuide />);

		await user.click(screen.getByRole("button", { name: "Controls" }));

		await waitFor(() => expect(screen.getByRole("button", { name: "Touch" })).toHaveAttribute("aria-pressed", "true"));
		expect(screen.getByText("Drag two fingers down.")).toBeInTheDocument();
	});

	it("switches to the keyboard controls", async () => {
		render(<ControlsGuide />);
		await user.click(screen.getByRole("button", { name: "Controls" }));

		await user.click(screen.getByRole("button", { name: "Keyboard" }));

		expect(await screen.findByText("Hold Space and the down arrow.")).toBeInTheDocument();
	});

	it("closes on Escape and returns focus to the controls button", async () => {
		render(<ControlsGuide />);
		const toggle = screen.getByRole("button", { name: "Controls" });
		await user.click(toggle);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(toggle).toHaveAttribute("aria-expanded", "false"));
		expect(toggle).toHaveFocus();
	});
});
