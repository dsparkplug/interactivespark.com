import { Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { flatGround } from "../../test/ground";
import { vec3 } from "../shared/vec3";
import { TrailBuffer } from "../simulation/TrailBuffer";
import { TrailRibbon } from "./TrailRibbon";

const settings = defaultConfig.trail;
const camera = new Vector3(0, 2, 5);

// A trail of the given number of points laid a metre apart along x.
function trailOf(count: number): TrailBuffer {
	const trail = new TrailBuffer(settings.maxPoints);
	const ground = flatGround();
	for (let i = 0; i < count; i++)
		trail.update({ position: vec3(i, 1, 0), energy: 1, time: 0, ground }, settings);
	return trail;
}

// The number of segments drawn, each two triangles from one point to the next.
function segmentsDrawn(ribbon: TrailRibbon): number {
	return ribbon.mesh.geometry.drawRange.count / 6;
}

describe("TrailRibbon", () => {
	it("draws nothing until the trail has a point", () => {
		const ribbon = new TrailRibbon(8);

		ribbon.update(trailOf(0), vec3(), camera, 0, settings, 1);

		expect(segmentsDrawn(ribbon)).toBe(0);
		expect(ribbon.mesh.visible).toBe(false);
	});

	it("hides itself again once the trail empties", () => {
		const ribbon = new TrailRibbon(8);
		ribbon.update(trailOf(3), vec3(3, 1, 0), camera, 0, settings, 1);
		const shownWithPoints = ribbon.mesh.visible;

		ribbon.update(trailOf(0), vec3(), camera, 0, settings, 1);

		expect(shownWithPoints).toBe(true);
		expect(ribbon.mesh.visible).toBe(false);
	});

	it("draws a segment from each trail point to the next and on to the spark", () => {
		const ribbon = new TrailRibbon(8);

		ribbon.update(trailOf(3), vec3(3, 1, 0), camera, 0, settings, 1);

		expect(segmentsDrawn(ribbon)).toBe(3);
	});

	it("draws only the newest points that fit its geometry, leaving room for the spark", () => {
		const ribbon = new TrailRibbon(8);

		ribbon.update(trailOf(20), vec3(20, 1, 0), camera, 0, settings, 1);
		const index = ribbon.mesh.geometry.index;

		expect(segmentsDrawn(ribbon)).toBe(7);
		expect(ribbon.mesh.geometry.drawRange.count).toBeLessThanOrEqual(index?.count ?? 0);
	});

	it("draws no more points than the configured maximum", () => {
		const ribbon = new TrailRibbon(20);
		const fewer = withConfig({ trail: { maxPoints: 8 } }).trail;

		ribbon.update(trailOf(12), vec3(12, 1, 0), camera, 0, fewer, 1);

		expect(segmentsDrawn(ribbon)).toBe(8);
	});
});
