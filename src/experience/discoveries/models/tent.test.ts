import { DoubleSide, Mesh, type Object3D, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { modelContext } from "../../../test/discoveryLight";
import { visualFrame } from "../../../test/visualFrame";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { DiscoveryType } from "../../types/Discovery";
import { tentLength } from "../tentLayout";
import type { DiscoveryVisual, VisualFrame } from "./DiscoveryVisual";
import { createTent } from "./tent";

interface Canvas {
	mesh: Object3D;
	material: DiscoveryMaterial;
}

// The canvas is the only part seen from both sides.
function canvasOf(tent: DiscoveryVisual): Canvas {
	const found: Canvas[] = [];
	tent.group.traverse((object) => {
		if (object instanceof Mesh && object.material instanceof DiscoveryMaterial && object.material.side === DoubleSide)
			found.push({ mesh: object, material: object.material });
	});
	const [canvas] = found;
	if (!canvas)
		throw new Error("The tent has no canvas.");

	return canvas;
}

function canvasGlow(tent: DiscoveryVisual): number {
	return canvasOf(tent).material.glowStrength.value;
}

function frame(time: number, motion: number): VisualFrame {
	return visualFrame({ time, motionTime: time * motion, motion });
}

describe("tent", () => {
	it("flickers the canvas glow with the firelight", () => {
		const tent = createTent(1, modelContext(DiscoveryType.Tent));

		tent.update(frame(0.1, 1));
		const first = canvasGlow(tent);
		tent.update(frame(0.3, 1));

		expect(canvasGlow(tent)).not.toBeCloseTo(first, 3);
	});

	it("holds the canvas glow steady without motion", () => {
		const tent = createTent(1, modelContext(DiscoveryType.Tent));

		tent.update(frame(0.1, 0));
		const first = canvasGlow(tent);
		tent.update(frame(0.3, 0));

		expect(canvasGlow(tent)).toBe(first);
	});

	it("is pitched along the slope of the ground, so neither end floats or sinks", () => {
		const slope = { heightAt: (x: number, z: number) => 2 + 0.1 * x - 0.05 * z };
		const tent = createTent(1, modelContext(DiscoveryType.Tent));
		tent.group.position.set(0, 2, 0);
		tent.group.rotation.y = 1;
		tent.group.updateWorldMatrix(true, true);

		tent.settle(slope);

		const { mesh } = canvasOf(tent);
		mesh.updateWorldMatrix(true, false);
		for (const x of [-tentLength / 2, tentLength / 2]) {
			const end = mesh.localToWorld(new Vector3(x, 0, 0));
			expect(end.y).toBeCloseTo(slope.heightAt(end.x, end.z), 2);
		}
	});
});
