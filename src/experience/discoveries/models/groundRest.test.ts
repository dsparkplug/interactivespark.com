import { Group, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { restOnGround } from "./groundRest";

const slope = { heightAt: (x: number, z: number) => 2 + 0.3 * x - 0.2 * z };

// A model placed on the slope at the origin, turned and scaled as the stage does, with a part standing away from it.
function placedPart(): { model: Group; part: Group } {
	const model = new Group();
	const part = new Group();
	part.position.set(1.5, 0, 0.8);
	model.add(part);
	model.position.set(0, 2, 0);
	model.rotation.y = 1;
	model.scale.setScalar(1.05);
	model.updateWorldMatrix(true, true);
	return { model, part };
}

function worldPoint(part: Group, x: number, z: number): Vector3 {
	part.updateWorldMatrix(true, false);
	return part.localToWorld(new Vector3(x, 0, z));
}

describe("restOnGround", () => {
	it("stands a part on the ground beneath it rather than at the model's height", () => {
		const { part } = placedPart();

		restOnGround(part, slope);

		const base = worldPoint(part, 0, 0);
		expect(base.y).toBeCloseTo(slope.heightAt(base.x, base.z));
		expect(base.y).not.toBeCloseTo(2);
	});

	it("tips a part to the slope so both ends of each span rest on the ground", () => {
		const { part } = placedPart();

		restOnGround(part, slope, 1.2, 0.8);

		for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, 0.4], [0, -0.4]] as const) {
			const end = worldPoint(part, x, z);
			expect(end.y).toBeCloseTo(slope.heightAt(end.x, end.z), 2);
		}
	});

	it("starts afresh each time, so a reused model does not keep the last slope", () => {
		const { part } = placedPart();
		restOnGround(part, { heightAt: () => 5 }, 1.2, 0.8);

		restOnGround(part, slope, 1.2, 0.8);

		const base = worldPoint(part, 0, 0);
		expect(base.y).toBeCloseTo(slope.heightAt(base.x, base.z), 2);
	});
});
