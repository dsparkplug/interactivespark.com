import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import { useColourThemeStore } from "@/theme/colourThemeStore";
import { ColourTheme } from "@/types/ColourTheme";
import type { TurnstileApi } from "@/types/Turnstile";
import { loadTurnstile } from "./turnstile";
import { TurnstileWidget } from "./TurnstileWidget";

vi.mock("./turnstile", () => ({ loadTurnstile: vi.fn() }));

function renderWidget(): ReturnType<typeof vi.fn> {
	const onError = vi.fn();
	render(<TurnstileWidget onToken={vi.fn()} onError={onError} />);
	return onError;
}

function renderWidgetWith(draw: TurnstileApi["render"]): ReturnType<typeof vi.fn> {
	vi.mocked(loadTurnstile).mockResolvedValue({ render: draw, remove: vi.fn() });
	return renderWidget();
}

describe("TurnstileWidget", () => {
	let warn: MockInstance<typeof console.warn>;

	beforeEach(() => {
		useColourThemeStore.setState({ chosen: null });
		warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
	});

	it("reports an error when Turnstile throws while rendering", async () => {
		const onError = renderWidgetWith(() => {
			throw new Error("Invalid sitekey.");
		});

		await waitFor(() => expect(onError).toHaveBeenCalledOnce());
	});

	it("logs why the check could not start", async () => {
		const fault = new Error("Invalid sitekey.");

		const onError = renderWidgetWith(() => {
			throw fault;
		});

		await waitFor(() => expect(onError).toHaveBeenCalledOnce());
		expect(warn).toHaveBeenCalledWith(expect.any(String), fault);
	});

	it.each([
		{ case: "no widget id", id: undefined },
		{ case: "an empty widget id", id: "" },
	])("reports an error when Turnstile renders with $case", async ({ id }) => {
		const onError = renderWidgetWith(() => id);

		await waitFor(() => expect(onError).toHaveBeenCalledOnce());
	});

	it("reports an error when Turnstile cannot load", async () => {
		vi.mocked(loadTurnstile).mockRejectedValue(new Error("Turnstile failed to load."));

		const onError = renderWidget();

		await waitFor(() => expect(onError).toHaveBeenCalledOnce());
	});

	it("draws the check in the page's colour theme", async () => {
		useColourThemeStore.setState({ chosen: ColourTheme.Light });
		const draw = vi.fn<TurnstileApi["render"]>(() => "widget");

		renderWidgetWith(draw);

		await waitFor(() => expect(draw).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ theme: ColourTheme.Light })));
	});
});
