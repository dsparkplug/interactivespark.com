import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { stubAudio } from "../test/fakeAudio";
import { FeckOffAiButton } from "./FeckOffAiButton";
import { inMilliseconds, musicSettings } from "./musicSettings";
import { useMusicStore } from "./musicStore";

function renderButton(): HTMLElement {
	render(<FeckOffAiButton id="feck-off-ai" />);
	return screen.getByRole("button", { name: "Feck Off AI" });
}

function waitOutLinger(): void {
	act(() => void vi.advanceTimersByTime(inMilliseconds(musicSettings.touchTooltipLinger)));
}

describe("FeckOffAiButton", () => {
	beforeEach(() => {
		stubAudio();
		useMusicStore.getState().reset();
	});

	it("shows its tooltip as soon as a finger touches it, asking for a tap rather than a click", () => {
		const button = renderButton();

		fireEvent.pointerDown(button, { pointerType: "touch" });

		expect(button).toHaveAttribute("data-touch-tooltip", "true");
		expect(button).toHaveAttribute("data-label", expect.stringMatching(/^Feck Off AI mode is off .* Tap to toggle\.$/));
	});

	it("keeps the tooltip after a tap long enough to read the new state, then hides it", () => {
		const button = renderButton();
		vi.useFakeTimers();

		fireEvent.pointerDown(button, { pointerType: "touch" });
		fireEvent.pointerUp(button, { pointerType: "touch" });
		fireEvent.click(button);
		const afterTap = { shown: button.getAttribute("data-touch-tooltip"), label: button.getAttribute("data-label") };
		waitOutLinger();

		expect(afterTap.shown).toBe("true");
		expect(afterTap.label).toMatch(/^Feck Off AI mode is on /);
		expect(button).toHaveAttribute("data-touch-tooltip", "false");
	});

	it("hides the tooltip without toggling when the finger slides off", () => {
		const button = renderButton();
		vi.useFakeTimers();

		fireEvent.pointerDown(button, { pointerType: "touch" });
		fireEvent.pointerCancel(button, { pointerType: "touch" });
		waitOutLinger();

		expect(button).toHaveAttribute("data-touch-tooltip", "false");
		expect(button).toHaveAttribute("aria-pressed", "false");
	});

	it("leaves a mouse to the hover tooltip, which asks for a click", () => {
		const button = renderButton();

		fireEvent.pointerDown(button, { pointerType: "mouse" });

		expect(button).toHaveAttribute("data-touch-tooltip", "false");
		expect(button).toHaveAttribute("data-label", expect.stringMatching(/Click to toggle\.$/));
	});
});
