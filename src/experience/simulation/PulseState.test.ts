import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import type { ExperienceConfig } from "../config/schema";
import { PulseState } from "./PulseState";

const config: ExperienceConfig = defaultConfig;

describe("PulseState", () => {
	it("expands, fades and respects the cooldown", () => {
		const pulse = new PulseState();
		const settings = config.pulse;

		expect(pulse.trigger({ x: 0, y: 0, z: 0 }, 0, settings)).toBe(true);
		expect(pulse.trigger({ x: 0, y: 0, z: 0 }, settings.cooldown / 2, settings)).toBe(false);
		pulse.update(0.5, settings);
		expect(pulse.radius).toBeCloseTo(settings.speed * 0.5, 5);
		expect(pulse.strength).toBeLessThan(1);

		runFrames(settings.maxRadius / settings.speed + frame, () => pulse.update(frame, settings));

		expect(pulse.active).toBe(false);
	});
});
