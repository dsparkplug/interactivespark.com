import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RideButton } from "./RideButton";

describe("RideButton", () => {
	it("offers to ride, or to stop while riding", () => {
		const { rerender } = render(<RideButton riding={false} onToggle={() => undefined} />);
		const ride = screen.getByRole("button", { name: "Ride" });

		rerender(<RideButton riding onToggle={() => undefined} />);

		expect(ride).toHaveAccessibleName("Stop");
	});

	it("toggles the ride when pressed", async () => {
		const user = userEvent.setup();
		const onToggle = vi.fn();
		render(<RideButton riding={false} onToggle={onToggle} />);
		const button = screen.getByRole("button", { name: "Ride" });

		await user.click(button);

		expect(onToggle).toHaveBeenCalledOnce();
	});
});
