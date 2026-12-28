import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import type { ExperienceConfig } from "../config/schema";
import type { Viewport } from "../types/Viewport";
import { LookAround } from "./LookAround";

const config: ExperienceConfig = defaultConfig;

describe("LookAround", () => {
	const settings = config.travel;
	const portrait = { aspect: 9 / 19.5, fov: settings.fov };

	function settle(look: LookAround, pointerX: number, viewport: Readonly<Viewport>): void {
		runFrames(5, () => look.update(pointerX, viewport, frame, settings));
	}

	it("turns a portrait view at the right edge as far round as a screen of the reference shape shows", () => {
		const look = new LookAround();
		const tanHalfHeight = Math.tan((settings.fov * Math.PI) / 360);
		const missing = Math.atan(tanHalfHeight * settings.lookAroundAspect) - Math.atan(tanHalfHeight * portrait.aspect);

		settle(look, 1, portrait);

		expect(look.yaw).toBeCloseTo(missing * settings.lookAround, 3);
	});

	it("turns to the left when the pointer is held at the left edge", () => {
		const look = new LookAround();

		settle(look, -1, portrait);

		expect(look.yaw).toBeLessThan(0);
	});

	it("keeps a portrait view straight while the pointer stays near the centre", () => {
		const look = new LookAround();

		settle(look, settings.lookAroundStart * 0.9, portrait);

		expect(look.yaw).toBe(0);
	});

	it("never turns a view wider than the reference shape", () => {
		const look = new LookAround();

		settle(look, 1, { aspect: settings.lookAroundAspect + 0.2, fov: settings.fov });

		expect(look.yaw).toBe(0);
	});
});
