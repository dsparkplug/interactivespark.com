import { MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { testGround } from "../../test/ground";
import { experienceConfigSchema, settingRegistry } from "../config/schema";
import type { GroundSurface } from "../procedural/GroundSurface";
import { GroundGrid } from "./GroundGrid";

const config = defaultConfig;
const everywhere = { from: Number.NEGATIVE_INFINITY, to: Number.POSITIVE_INFINITY };
const nowhere = { from: Number.POSITIVE_INFINITY, to: Number.POSITIVE_INFINITY };

function grid(size = config.terrain.gridSize): GroundGrid {
	const ground = testGround(3);
	return new GroundGrid(ground, new MeshBasicMaterial(), size);
}

function vertices(target: GroundGrid): number {
	return target.mesh.geometry.getAttribute("position").count;
}

function heights(target: GroundGrid): number[] {
	const position = target.mesh.geometry.getAttribute("position");
	return Array.from({ length: position.count }, (_, i) => position.getY(i));
}

// How many vertices sit lower than the same patch with nothing sunk.
function sunkVertices(covered: { from: number; to: number }): number {
	const level = grid();
	level.follow(0, 0, 0, config.terrain, nowhere);
	const target = grid();
	target.follow(0, 0, 0, config.terrain, covered);
	const unsunk = heights(level);
	return heights(target).filter((height, i) => height < (unsunk[i] ?? 0) - 1e-6).length;
}

// How many points a metre apart on the trail lie inside a patch around the traveller, and how many of those the patch
// does not draw as trail.
function markedTrail(ground: GroundSurface, settings: typeof config.terrain, travelled: number): { crossings: number; unmarked: number } {
	const { gridSize: size, gridResolution: resolution } = settings;
	const sample = { x: 0, z: 0, heading: 0 };
	const target = new GroundGrid(ground, new MeshBasicMaterial(), size);
	const here = ground.trail.sample(travelled, sample);
	target.follow(here.x, here.z, travelled, settings, nowhere);

	const mask = target.mesh.geometry.getAttribute("trailMask");
	const step = size / resolution;
	const originX = target.mesh.position.x - size / 2;
	const originZ = target.mesh.position.z - size / 2;
	let crossings = 0;
	let unmarked = 0;
	for (let along = Math.max(0, travelled - 3 * size); along <= travelled + 3 * size; along++) {
		ground.trail.sample(along, sample);
		const column = Math.round((sample.x - originX) / step);
		const row = Math.round((sample.z - originZ) / step);
		if (column < 0 || column > resolution || row < 0 || row > resolution)
			continue;

		crossings++;
		if (mask.getX(row * (resolution + 1) + column) === 0)
			unmarked++;
	}
	return { crossings, unmarked };
}

describe("GroundGrid", () => {
	it("builds the first patch at the configured resolution straight away", () => {
		const target = grid();

		target.follow(0, 0, 0, config.terrain, everywhere);

		expect(vertices(target)).toBe((config.terrain.gridResolution + 1) ** 2);
	});

	it("keeps drawing the current patch while a re-centre is prepared, then moves it", () => {
		const target = grid();
		target.follow(0, 0, 0, config.terrain, everywhere);
		const far = config.terrain.recentreDistance * 2;

		target.follow(far, 0, 0, config.terrain, everywhere);
		const during = target.mesh.position.x;
		for (let frame = 0; frame < config.terrain.recentreFrames; frame++)
			target.follow(far, 0, 0, config.terrain, everywhere);

		expect(during).toBe(0);
		expect(target.mesh.position.x).toBe(far);
	});

	it("swaps in a patch of a new resolution once it has been prepared over several frames", () => {
		const target = grid();
		target.follow(0, 0, 0, config.terrain, everywhere);
		const coarser = { ...config.terrain, gridResolution: 40 };

		target.follow(0, 0, 0, coarser, everywhere);
		const during = vertices(target);
		for (let frame = 0; frame < coarser.recentreFrames; frame++)
			target.follow(0, 0, 0, coarser, everywhere);

		expect(during).toBe((config.terrain.gridResolution + 1) ** 2);
		expect(vertices(target)).toBe(41 * 41);
	});

	it("applies a new ground sink while the camera stands still", () => {
		const target = grid();
		target.follow(0, 0, 0, config.terrain, everywhere);
		const before = heights(target);
		const deeper = { ...config.terrain, groundSink: config.terrain.groundSink + 0.5 };

		for (let frame = 0; frame <= config.terrain.recentreFrames; frame++)
			target.follow(0, 0, 0, deeper, everywhere);

		const deepest = Math.max(...heights(target).map((height, i) => (before[i] ?? 0) - height));
		expect(deepest).toBeCloseTo(0.5, 5);
	});

	it("sinks the trail only along the stretch the trail surface mesh covers", () => {
		const all = sunkVertices(everywhere);
		const covered = sunkVertices({ from: -20, to: 20 });

		expect(covered).toBeGreaterThan(0);
		expect(covered).toBeLessThan(all);
	});

	it("marks the tread wherever the trail crosses a patch larger than the default", () => {
		const { crossings, unmarked } = markedTrail(testGround(3), { ...config.terrain, gridSize: 200, gridResolution: 400 }, 1000);

		expect(crossings).toBeGreaterThan(0);
		expect(unmarked).toBe(0);
	});

	// How far apart along the trail its loops come back depends on how often it bends, and is furthest near these.
	it.each([0.02, 0.035])("marks the tread wherever the most winding trail crosses the patch, bending at %f", (windingFrequency) => {
		const windingAmount = settingRegistry.get(experienceConfigSchema.shape.terrain.shape.windingAmount)?.max;
		const winding = withConfig({ terrain: { windingAmount, windingFrequency } });

		const marked = [1, 2, 3, 4, 5].flatMap((seed) => [200, 400, 600].map((travelled) =>
			markedTrail(testGround(seed, winding), winding.terrain, travelled)));

		expect(winding.terrain.windingAmount).toBeGreaterThan(config.terrain.windingAmount);
		expect(marked.filter(({ unmarked }) => unmarked > 0)).toEqual([]);
	});
});
