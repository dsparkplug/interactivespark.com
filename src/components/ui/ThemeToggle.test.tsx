import { render, screen, waitFor } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "@/app/routes";
import { homePage } from "@/content/pageMeta";
import { colourThemeStorage } from "@/storage/storageKeys";
import { useColourThemeStore } from "@/theme/colourThemeStore";
import { ColourTheme } from "@/types/ColourTheme";
import { stubMatchMedia } from "../../test/matchMedia";
import { memoryStorage } from "../../test/storage";

const [shell] = routes;

function TextPage(): ReactNode {
	return (
		<main>
			<Link to={homePage.path}>Back to the forest</Link>
		</main>
	);
}

function renderAt(path: string): void {
	const router = createMemoryRouter([{
		element: shell?.element,
		children: [
			{ path: homePage.path, element: <p>Forest</p> },
			{ path: "/about", element: <TextPage /> },
		],
	}], { initialEntries: [path] });
	render(<RouterProvider router={router} />);
}

function stubSystemTheme(prefersLight: boolean): void {
	stubMatchMedia((query) => prefersLight && query === "(prefers-color-scheme: light)");
}

function documentTheme(): string | undefined {
	return document.documentElement.dataset.theme;
}

describe("ThemeToggle in the site shell", () => {
	let user: UserEvent;
	let storage: ReturnType<typeof memoryStorage>;

	beforeEach(() => {
		user = userEvent.setup();
		storage = memoryStorage();
		vi.stubGlobal("localStorage", storage);
		useColourThemeStore.setState({ chosen: null });
	});

	afterEach(() => {
		delete document.documentElement.dataset.theme;
	});

	it("follows the system preference until the visitor chooses", () => {
		stubSystemTheme(true);

		renderAt("/about");

		expect(screen.getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
		expect(documentTheme()).toBe(ColourTheme.Light);
	});

	it("switches a text page to light mode and remembers the choice", async () => {
		stubSystemTheme(false);
		renderAt("/about");

		await user.click(screen.getByRole("button", { name: "Switch to light mode" }));

		await waitFor(() => expect(documentTheme()).toBe(ColourTheme.Light));
		expect(storage.getItem(colourThemeStorage.key)).toBe(ColourTheme.Light);
	});

	it("keeps a chosen dark theme when the system prefers light", async () => {
		stubSystemTheme(true);
		renderAt("/about");

		await user.click(screen.getByRole("button", { name: "Switch to dark mode" }));

		await waitFor(() => expect(documentTheme()).toBe(ColourTheme.Dark));
		expect(storage.getItem(colourThemeStorage.key)).toBe(ColourTheme.Dark);
	});

	it("is operated from the keyboard", async () => {
		stubSystemTheme(false);
		renderAt("/about");

		screen.getByRole("button", { name: "Switch to light mode" }).focus();
		await user.keyboard("{Enter}");

		await waitFor(() => expect(documentTheme()).toBe(ColourTheme.Light));
		expect(screen.getByRole("button", { name: "Switch to dark mode" })).toHaveFocus();
	});

	it("names the other theme in its tooltip, which changes after each switch", async () => {
		stubSystemTheme(false);
		renderAt("/about");
		const toggle = screen.getByRole("button", { name: "Switch to light mode" });
		expect(toggle).toHaveAttribute("data-label", "Switch to light mode");

		await user.click(toggle);

		await waitFor(() => expect(toggle).toHaveAttribute("data-label", "Switch to dark mode"));
	});

	it("keeps the forest dark when the visitor has chosen light mode", async () => {
		stubSystemTheme(false);
		useColourThemeStore.setState({ chosen: ColourTheme.Light });
		renderAt("/about");

		await user.click(screen.getByRole("link", { name: "Back to the forest" }));

		await waitFor(() => expect(screen.getByText("Forest")).toBeInTheDocument());
		expect(documentTheme()).toBe(ColourTheme.Dark);
		expect(screen.queryByRole("button", { name: /^Switch to/ })).not.toBeInTheDocument();
	});
});
