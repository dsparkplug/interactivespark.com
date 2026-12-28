import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LiveAnnouncer } from "./LiveAnnouncer";

describe("LiveAnnouncer", () => {
	it("replaces its text when the same message is announced again, so it is read out again", () => {
		const { rerender } = render(<LiveAnnouncer message="A koala watches from the dark." serial={1} />);
		const first = screen.getByRole("status").firstElementChild;

		rerender(<LiveAnnouncer message="A koala watches from the dark." serial={2} />);

		expect(screen.getByRole("status")).toHaveTextContent("A koala watches from the dark.");
		expect(screen.getByRole("status").firstElementChild).not.toBe(first);
	});

	it("keeps the same live region between announcements", () => {
		const { rerender } = render(<LiveAnnouncer message="A koala watches from the dark." serial={1} />);
		const region = screen.getByRole("status");

		rerender(<LiveAnnouncer message="A wombat shuffles past." serial={2} />);

		expect(screen.getByRole("status")).toBe(region);
	});
});
