import { describe, expect, it } from "vitest";
import { withConfig } from "../../test/configs";
import { activeChunks } from "../../test/forestChunks";
import { frame, runFrames } from "../../test/frames";
import { holdOnTrack, pointAway } from "../../test/guideSpark";
import { lineCrossesColumn } from "../../test/plantColumns";
import { slowTestTimeout } from "../../test/timeouts";
import { type Vec3, vec3 } from "../shared/vec3";
import { DiscoveryPhase, DiscoveryType } from "../types/Discovery";
import type { ScreenPoint } from "../types/ScreenPoint";
import { Simulation } from "./Simulation";

const config = withConfig({ discoveries: { revealProbability: 1, cueProbability: 0.5, minimumInterval: 0 } });
const framesBetweenChecks = 10;
// Nothing is lit enough to be found from further off, apart from the tent, which lights itself.
const furthestLit = 18;
const phases = [DiscoveryPhase.Hidden, DiscoveryPhase.Noticed, DiscoveryPhase.Revealed];

const screen: ScreenPoint = { x: 0, y: 0 };

interface Tally {
	checks: number;
	glideChecks: number;
	types: Set<DiscoveryType>;
	blocked: string[];
}

// On the screen, or close enough to its sides that part of a large animal could be.
function isOnScreen({ rig, viewport }: Simulation, { x, y, z }: Readonly<Vec3>): boolean {
	return rig.project(x, y, z, viewport, screen) && Math.abs(screen.x) < 1.3;
}

function checkView(simulation: Simulation, tally: Tally, gliding: boolean): void {
	const { active } = simulation.discoveries;
	if (!active || !phases.includes(active.phase) || !isOnScreen(simulation, active))
		return;

	const eye = simulation.rig.position;
	const dx = active.x - eye.x;
	const dz = active.z - eye.z;
	const distance = Math.hypot(dx, dz);
	if (distance > furthestLit && active.type !== DiscoveryType.Tent)
		return;

	const reach = config.discoveries.types[active.type].footprint * active.scale * 0.9;
	const sideX = (-dz / distance) * reach;
	const sideZ = (dx / distance) * reach;
	const targets = [
		vec3(active.x, active.y + reach, active.z),
		vec3(active.x, active.y + 0.1, active.z),
		vec3(active.x + sideX, active.y + reach, active.z + sideZ),
		vec3(active.x - sideX, active.y + reach, active.z - sideZ),
	];
	tally.checks++;
	tally.glideChecks += gliding ? 1 : 0;
	tally.types.add(active.type);
	for (const site of activeChunks(simulation.forest).flatMap((chunk) => chunk.plants.sites)) {
		if (site.columns.some((column) => targets.some((target) => lineCrossesColumn(eye, target, column))))
			tally.blocked.push(`${site.species} in front of ${active.type} ${distance.toFixed(1)} m away`);
	}
}

// Points at whatever is there, so the visitor glides up to it, as far as the glide goes.
function glideTowards(simulation: Simulation, seconds: number, onFrame: () => void): void {
	runFrames(seconds, () => {
		const { active } = simulation.discoveries;
		if (active && simulation.rig.project(active.x, active.y + 0.3, active.z, simulation.viewport, screen))
			simulation.pointer.setPosition(Math.max(-0.95, Math.min(0.95, screen.x)), Math.max(-0.95, Math.min(0.95, screen.y)));
		simulation.tick(frame);
		onFrame();
	});
}

describe("Plants in front of discoveries", () => {
	// Half the seeds at a time, so that each test stays well within its time limit.
	describe.each([
		["an upright phone", 9 / 19.5],
		["an ordinary screen", 16 / 9],
		["a very wide screen", 21 / 9],
	])("on %s", (_screen, aspect) => {
		it.each([[1, 7], [42, 99]])("never hide one from where the visitor stops or glides to, with seeds %i and %i", (...seeds) => {
			const tally: Tally = { checks: 0, glideChecks: 0, types: new Set(), blocked: [] };
			for (const seed of seeds) {
				const simulation = new Simulation(seed, () => config);
				simulation.setViewport(aspect, config.travel.fov);
				let frames = 0;
				const check = (gliding: boolean) => () => {
					frames++;
					if (frames % framesBetweenChecks === 0)
						checkView(simulation, tally, gliding);
				};

				for (let pause = 0; pause < 4; pause++) {
					holdOnTrack(simulation, 3, check(false));
					pointAway(simulation, 3.5, check(false));
					glideTowards(simulation, 4, check(true));
				}
			}

			expect(tally.blocked).toEqual([]);
			expect(tally.checks).toBeGreaterThan(100);
			expect(tally.glideChecks).toBeGreaterThan(50);
			expect(tally.types.size).toBeGreaterThan(4);
		}, slowTestTimeout);
	});
});
