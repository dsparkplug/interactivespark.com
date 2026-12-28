import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { faintView, updateFaintView } from "./faint";
import { advanceSmother, closeSmother, smother } from "./smother";

const settings = { ...defaultConfig.discoveries.yowie, smotherTime: 0.5, darkTime: 2, wakeTime: 4 };

// The view `seconds` after the hand closes over the light.
function viewAfter(seconds: number, time = 0.37, tuned = settings): ReturnType<typeof faintView> {
	const state = smother();
	closeSmother(state);
	advanceSmother(state, seconds, tuned);
	const view = faintView();
	updateFaintView(view, state, tuned, time);
	return view;
}

describe("updateFaintView", () => {
	it("leaves the view as usual while the light is not being put out", () => {
		const view = faintView();
		updateFaintView(view, smother(), settings, 1);

		expect(view).toEqual(faintView());
	});

	it("shakes the view as the hand closes, and shuts the eyes by the time the light is out", () => {
		const closing = viewAfter(0.1);
		const shut = viewAfter(0.49);

		expect(closing.shown).toBe(true);
		expect(Math.abs(closing.yaw) + Math.abs(closing.pitch) + Math.abs(closing.roll)).toBeGreaterThan(0);
		expect(closing.lids).toBe(1);
		expect(shut.lids).toBeLessThan(0.05);
	});

	it("is black and still while the visitor is out", () => {
		const view = viewAfter(1.5);

		expect(view).toMatchObject({ shown: true, lids: 0, yaw: 0, pitch: 0, roll: 0 });
	});

	it("comes round blurred, doubled and swaying, with the eyes fluttering open", () => {
		const early = viewAfter(2.5 + 0.6);
		const blink = viewAfter(2.5 + 1);
		const late = viewAfter(2.5 + 3.9);

		expect(early.lids).toBeGreaterThan(blink.lids);
		expect(early.blur).toBe(settings.wakeBlur);
		expect(Math.hypot(early.ghostX, early.ghostY)).toBeGreaterThan(0);
		expect(early.roll).not.toBe(0);
		expect(late.lids).toBe(1);
		expect(late.blur).toBeLessThan(settings.wakeBlur * 0.01);
	});

	it("neither shakes nor sways when both are turned off, as under reduced motion", () => {
		const still = { ...settings, shake: 0, sway: 0 };

		const closing = viewAfter(0.1, 0.37, still);
		const waking = viewAfter(2.5 + 1, 0.37, still);

		expect([closing.yaw, closing.pitch, closing.roll, waking.pitch, waking.roll].every((angle) => angle === 0)).toBe(true);
	});
});
