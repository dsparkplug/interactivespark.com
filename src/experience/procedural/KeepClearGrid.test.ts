import { describe, expect, it } from "vitest";
import type { PlantColumn } from "../types/Plants";
import { KeepClearGrid, type SwathEnd } from "./KeepClearGrid";
import { SeededRandom } from "./seededRandom";

const area = { minX: -10, minZ: -10, maxX: 10, maxZ: 10 };
const floor = -1;
// Cells and bands are covered whole, so something this far from a marked shape may still count as touching it.
const slack = 0.6;

function column(x: number, z: number, overrides: Partial<PlantColumn> = {}): PlantColumn {
	return { x, z, radius: 0.1, low: 0, high: 1, ...overrides };
}

describe("KeepClearGrid", () => {
	it("is clear until something is marked", () => {
		expect(new KeepClearGrid(area, floor).isClear(column(0, 0))).toBe(true);
	});

	it("counts everything outside its area as marked", () => {
		expect(new KeepClearGrid(area, floor).isClear(column(9.95, 0))).toBe(false);
	});

	it("keeps a column out of a marked one, however little they overlap", () => {
		const grid = new KeepClearGrid(area, floor);
		grid.markColumn(column(0, 0, { radius: 1 }));

		expect(grid.isClear(column(1.05, 0))).toBe(false);
		expect(grid.isClear(column(1 + slack, 0))).toBe(true);
	});

	it("lets a column stand under or over a marked one", () => {
		const grid = new KeepClearGrid(area, floor);
		grid.markColumn(column(0, 0, { low: 1, high: 2 }));

		expect(grid.isClear(column(0, 0, { low: 0, high: 0.7 }))).toBe(true);
		expect(grid.isClear(column(0, 0, { low: 2.3, high: 4 }))).toBe(true);
		expect(grid.isClear(column(0, 0, { low: 0, high: 1.1 }))).toBe(false);
		expect(grid.isClear(column(0, 0, { low: 1.9, high: 4 }))).toBe(false);
	});

	it("keeps a column out of a marked one that is wholly higher than the grid's bands reach", () => {
		const grid = new KeepClearGrid(area, floor);
		grid.markColumn(column(0, 0, { low: 9, high: 10 }));

		expect(grid.isClear(column(0, 0, { low: 9, high: 10 }))).toBe(false);
	});

	// The cost of counting every height above the bands as the top band: something higher up blocks a column that only
	// reaches into the top band, which is between 7.75 m and 8 m above the floor.
	it("keeps a column in the top band out of a marked one above the bands", () => {
		const grid = new KeepClearGrid(area, floor);
		grid.markColumn(column(0, 0, { low: 9, high: 10 }));

		expect(grid.isClear(column(0, 0, { low: floor + 7.8, high: floor + 7.9 }))).toBe(false);
		expect(grid.isClear(column(0, 0, { low: floor + 7.4, high: floor + 7.6 }))).toBe(true);
	});

	it("keeps columns out of the whole of a swath in any direction, whatever its width and slope", () => {
		const random = new SeededRandom(3);
		const end = (): SwathEnd => {
			const low = random.range(0, 2);
			return { x: random.range(-9, 9), z: random.range(-9, 9), halfWidth: random.range(0, 1), low, high: low + random.range(0.1, 1) };
		};

		for (let i = 0; i < 300; i++) {
			const grid = new KeepClearGrid(area, floor);
			const from = end();
			const to = end();
			grid.markSwath(from, to);
			const t = random.next();
			const mix = (a: number, b: number): number => a + (b - a) * t;
			const length = Math.hypot(to.x - from.x, to.z - from.z);
			const across = mix(from.halfWidth, to.halfWidth) * random.range(-1, 1);
			const x = mix(from.x, to.x) - ((to.z - from.z) / length) * across;
			const z = mix(from.z, to.z) + ((to.x - from.x) / length) * across;
			const y = mix(mix(from.low, to.low), mix(from.low, to.low) + 0.01);
			if (Math.abs(x) < 9.7 && Math.abs(z) < 9.7)
				expect(grid.isClear({ x, z, radius: 0, low: y, high: y })).toBe(false);
		}
	});

	it("leaves the space beside and under a swath clear", () => {
		const grid = new KeepClearGrid(area, floor);
		grid.markSwath({ x: -8, z: 0, halfWidth: 0.5, low: 1, high: 1.5 }, { x: 8, z: 0, halfWidth: 1, low: 1, high: 1.5 });

		expect(grid.isClear(column(0, 0.75 + slack))).toBe(true);
		expect(grid.isClear(column(0, 0, { high: 0.7 }))).toBe(true);
		expect(grid.isClear(column(0, 0, { low: 2 }))).toBe(true);
	});
});
