import { MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { testGround } from "../../test/ground";
import { TrailSurfaceMesh } from "./TrailSurfaceMesh";

const config = defaultConfig;

function strip(): TrailSurfaceMesh {
	const ground = testGround(3);
	return new TrailSurfaceMesh(ground, new MeshBasicMaterial(), config.terrain.trailRowSpacing, config.terrain.trailColumns);
}

function contents(target: TrailSurfaceMesh): unknown {
	const geometry = target.mesh.geometry;
	return {
		drawRange: { ...geometry.drawRange },
		attributes: ["position", "normal", "uv", "trailU", "trailS"].map((name) => Array.from(geometry.getAttribute(name).array)),
	};
}

describe("TrailSurfaceMesh", () => {
	it("stays hidden until it first follows the traveller, so it never draws an empty range", () => {
		const target = strip();
		const hiddenBefore = !target.mesh.visible;

		target.follow(0);

		expect(hiddenBefore).toBe(true);
		expect(target.mesh.visible).toBe(true);
	});

	it("reports the stretch of trail it covers, from behind the traveller to well ahead", () => {
		const target = strip();

		target.follow(100);

		const { from, to } = target.covered;
		const drawn = Array.from(target.mesh.geometry.getAttribute("trailS").array);
		expect(from).toBeLessThan(100);
		expect(to).toBeGreaterThan(100);
		expect(Math.min(...drawn)).toBeCloseTo(from, 5);
		expect(Math.max(...drawn)).toBeCloseTo(to, 5);
	});

	it("matches a strip built in one go after advancing a few rows at a time", () => {
		const stepped = strip();
		const direct = strip();

		for (let travelled = 0; travelled <= 65; travelled += 2.5)
			stepped.follow(travelled);
		direct.follow(65);

		expect(contents(stepped)).toEqual(contents(direct));
	});

	it("matches a strip built in one go after backing up", () => {
		const stepped = strip();
		const direct = strip();

		for (let travelled = 0; travelled <= 65; travelled += 2.5)
			stepped.follow(travelled);
		for (let travelled = 65; travelled >= 50; travelled -= 2.5)
			stepped.follow(travelled);
		direct.follow(50);

		expect(contents(stepped)).toEqual(contents(direct));
	});
});
