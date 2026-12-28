import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import { flatGround, testTrail } from "../../test/ground";
import { rigInput } from "../../test/rigInput";
import type { ScreenPoint } from "../types/ScreenPoint";
import { CameraRig } from "./CameraRig";

const settings = defaultConfig.travel;
const input = rigInput({ distance: 40, motionScale: 0 });

function ride(rig: CameraRig, seconds: number): void {
	runFrames(seconds, () => rig.update(input, frame, settings));
}

describe("CameraRig", () => {
	it("absorbs a sudden step in the ground on its suspension", () => {
		const ground = flatGround();
		const rig = new CameraRig(testTrail(1), ground);
		ride(rig, 0.5);

		ground.height = 0.2;
		ride(rig, frame);

		expect(rig.position.y - settings.cameraHeight).toBeLessThan(0.05);
	});

	it("settles at the new ground height a moment after a step", () => {
		const ground = flatGround();
		const rig = new CameraRig(testTrail(1), ground);
		ride(rig, 0.5);

		ground.height = 0.2;
		ride(rig, 0.5);

		expect(rig.position.y - settings.cameraHeight).toBeCloseTo(0.2, 3);
	});

	it("starts at the ground's height on its first frame", () => {
		const ground = flatGround();
		const rig = new CameraRig(testTrail(1), ground);
		ground.height = 0.2;

		ride(rig, frame);

		expect(rig.position.y - settings.cameraHeight).toBeCloseTo(0.2, 6);
	});
});

describe("CameraRig.project", () => {
	it("puts a point straight ahead at the centre and a point to the right at positive x", () => {
		const rig = new CameraRig(testTrail(1), flatGround());
		ride(rig, frame);
		const viewport = { aspect: 16 / 9, fov: settings.fov };
		const centre: ScreenPoint = { x: 9, y: 9 };
		const right: ScreenPoint = { x: 0, y: 0 };

		rig.project(
			rig.position.x + rig.forward.x * 5,
			rig.position.y + rig.forward.y * 5,
			rig.position.z + rig.forward.z * 5,
			viewport,
			centre,
		);
		rig.project(
			rig.position.x + rig.forward.x * 5 + rig.right.x,
			rig.position.y + rig.forward.y * 5,
			rig.position.z + rig.forward.z * 5 + rig.right.z,
			viewport,
			right,
		);

		expect(centre.x).toBeCloseTo(0, 5);
		expect(centre.y).toBeCloseTo(0, 5);
		expect(right.x).toBeGreaterThan(0);
		expect(rig.project(rig.position.x - rig.forward.x, rig.position.y, rig.position.z - rig.forward.z, viewport, right)).toBe(false);
	});
});
