import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HomePage } from "./HomePage";
import { RouteErrorPage } from "./RouteErrorPage";

vi.mock("@/experience/InteractiveForest", () => {
	throw new Error("The forest's code failed to download.");
});

describe("HomePage", () => {
	it("shows the error page when the forest's code fails to download", async () => {
		vi.spyOn(console, "error").mockImplementation(() => undefined);
		const router = createMemoryRouter([{ path: "/", element: <HomePage />, errorElement: <RouteErrorPage /> }]);

		render(<RouterProvider router={router} />);

		// Polling by text is cheap; a role query computed on every poll over the home page's overlay is not.
		await screen.findByText("Lost in the Dark");
		expect(screen.getByRole("heading", { name: "Lost in the Dark" })).toBeInTheDocument();
		expect(screen.queryByText(/can't show the interactive forest/)).not.toBeInTheDocument();
	});
});
