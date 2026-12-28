import { describe, expect, it } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { travelThenPause } from "../../test/guideSpark";
import { startlesEyes, torchBrightness } from "../discoveries/reach";
import { lightSample } from "./LightShape";
import { Simulation } from "./Simulation";

function travelThenRest(simulation: Simulation, restSeconds: number, onFrame?: () => void): void {
	travelThenPause(simulation, 4, restSeconds, onFrame);
}

describe("AmbientLife", () => {
	const lively = withConfig({
		...noPlants,
		ambient: {
			eyeshineIntervalMin: 0.5,
			eyeshineIntervalMax: 1,
			eyeshineMaximum: 2,
			flyerIntervalMin: 3,
			flyerIntervalMax: 4,
		},
	});

	it("shows eyes in the dark without exceeding the configured number", () => {
		const simulation = new Simulation(4, () => lively);
		let most = 0;
		let seen = 0;

		travelThenRest(simulation, 6, () => {
			const active = simulation.ambient.eyes.filter((eyes) => eyes.active).length;
			most = Math.max(most, active);
			seen += active;
		});

		expect(seen).toBeGreaterThan(0);
		expect(most).toBeLessThanOrEqual(2);
	});

	it("puts eyes out of the glow, and they vanish once the glow reaches them", () => {
		const simulation = new Simulation(8, () => lively);
		const wasActive = simulation.ambient.eyes.map(() => false);
		let inLight = 0;
		let checked = 0;
		let vanished = 0;

		travelThenRest(simulation, 8, () => {
			const { glowCentre, glowRadius } = simulation.light.shape;
			const reach = glowRadius * lively.ambient.eyeshineStartled;
			simulation.ambient.eyes.forEach((eyes, index) => {
				const distance = Math.hypot(eyes.x - glowCentre.x, eyes.z - glowCentre.z);
				if (eyes.active) {
					checked++;
					if (distance < reach)
						inLight++;
				} else if (wasActive[index] && distance < reach) {
					vanished++;
				}
				wasActive[index] = eyes.active;
			});
		});

		expect(checked).toBeGreaterThan(0);
		expect(inLight).toBe(0);
		expect(vanished).toBeGreaterThan(0);
	});

	it("keeps eyes out of the torch's beam, and they vanish once it reaches them", () => {
		const simulation = new Simulation(8, () => lively);
		const wasActive = simulation.ambient.eyes.map(() => false);
		const sample = lightSample();
		let checked = 0;
		let lit = 0;

		travelThenRest(simulation, 12, () => {
			simulation.ambient.eyes.forEach((eyes, index) => {
				if (eyes.active) {
					checked++;
					const brightness = torchBrightness(simulation.light, eyes.x, eyes.y, eyes.z, sample);
					if (wasActive[index] && startlesEyes(brightness, lively.light.eyeshineBrightness))
						lit++;
				}
				wasActive[index] = eyes.active;
			});
		});

		expect(checked).toBeGreaterThan(0);
		expect(lit).toBe(0);
	});

	it("puts eyes in the configured band of darkness and colours them by the warm share", () => {
		const banded = withConfig({ ambient: { eyeshineDarkStart: 2, eyeshineDarkEnd: 2.5, eyeshineWarmShare: 0 } }, lively);
		const simulation = new Simulation(8, () => banded);
		const wasActive = simulation.ambient.eyes.map(() => false);
		const appeared: number[] = [];
		let warm = 0;

		travelThenRest(simulation, 8, () => {
			const { glowCentre, glowRadius } = simulation.light.shape;
			simulation.ambient.eyes.forEach((eyes, index) => {
				if (eyes.active && !wasActive[index]) {
					appeared.push(Math.hypot(eyes.x - glowCentre.x, eyes.z - glowCentre.z) / glowRadius);
					if (eyes.warm)
						warm++;
				}
				wasActive[index] = eyes.active;
			});
		});

		expect(appeared.length).toBeGreaterThan(0);
		expect(Math.min(...appeared)).toBeGreaterThanOrEqual(2);
		expect(Math.max(...appeared)).toBeLessThanOrEqual(2.5);
		expect(warm).toBe(0);
	});

	it("sends a flyer across the sky within the configured interval", () => {
		const simulation = new Simulation(2, () => lively);
		let flew = false;

		travelThenRest(simulation, 6, () => {
			flew ||= simulation.ambient.flyer.active;
		});

		expect(flew).toBe(true);
	});

	it("sends a group of flyers no larger than the configured count, led by the first", () => {
		const cauldron = withConfig({ ambient: { flyerCountMin: 5, flyerCountMax: 12, flyerStagger: 2 } }, lively);
		const simulation = new Simulation(2, () => cauldron);
		const counts = new Set<number>();
		const leaderDelays = new Set<number | undefined>();
		let lifeError = 0;
		let longest = 0;

		travelThenRest(simulation, 6, () => {
			const flyer = simulation.ambient.flyer;
			if (!flyer.active)
				return;

			counts.add(flyer.count);
			const members = flyer.members.slice(0, flyer.count);
			const lastDelay = Math.max(...members.map((member) => member.delay));
			longest = Math.max(longest, lastDelay);
			leaderDelays.add(members[0]?.delay);
			lifeError = Math.max(lifeError, Math.abs(flyer.life - (flyer.duration + lastDelay)));
		});

		expect([...leaderDelays]).toEqual([0]);
		expect(lifeError).toBeLessThan(0.005);
		expect(counts.size).toBeGreaterThan(0);
		expect([...counts].every((count) => count >= 5 && count <= 12)).toBe(true);
		expect(longest).toBeGreaterThan(0);
		expect(longest).toBeLessThanOrEqual(2);
	});
});
