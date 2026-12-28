import { describe, expect, it } from "vitest";
import { vec3 } from "../shared/vec3";
import { type ActiveDiscovery, DiscoveryOrigin, DiscoveryPhase, DiscoveryType, ModelOrientation } from "../types/Discovery";
import { cameraOnPlusZ, poseFor } from "./modelPose";
import { pointBody } from "./reach";

function onBranch(yaw: number, pitch: number): ActiveDiscovery {
	return {
		id: 1,
		type: DiscoveryType.Possum,
		x: 0,
		y: 2,
		z: 0,
		facing: 0,
		branch: { yaw, pitch },
		scale: 1,
		seed: 1,
		origin: DiscoveryOrigin.Pause,
		body: pointBody,
		phase: DiscoveryPhase.Revealed,
		eyeshineLeft: 1,
	};
}

describe("poseFor", () => {
	it("heads out along a branch and up its slope when the tip is nearer the camera", () => {
		const active = onBranch(0, 0.3);

		const pose = poseFor(ModelOrientation.Branch, active, vec3(4, 1, 3), { yaw: 0, tilt: 0 });

		expect(pose.yaw).toBeCloseTo(0);
		expect(pose.tilt).toBeCloseTo(0.3);
	});

	it("heads in along a branch and down its slope when the trunk is nearer the camera", () => {
		const active = onBranch(0, 0.3);

		const pose = poseFor(ModelOrientation.Branch, active, vec3(-4, 1, 3), { yaw: 0, tilt: 0 });

		expect(pose.yaw).toBeCloseTo(Math.PI);
		expect(pose.tilt).toBeCloseTo(-0.3);
	});

	it("follows the branch's own heading rather than the camera's", () => {
		const active = onBranch(Math.PI / 2, 0);

		const pose = poseFor(ModelOrientation.Branch, active, vec3(1, 1, -4), { yaw: 0, tilt: 0 });

		expect(pose.yaw).toBeCloseTo(Math.PI / 2);
	});

	it("faces a model across a branch squarely out on the camera's side", () => {
		const active = onBranch(0, 0.3);

		const near = poseFor(ModelOrientation.AcrossBranch, active, vec3(0, 1, 5), { yaw: 0, tilt: 1 });
		const nearYaw = near.yaw;
		const far = poseFor(ModelOrientation.AcrossBranch, active, vec3(0, 1, -5), { yaw: 0, tilt: 1 });

		expect(Math.sin(nearYaw)).toBeCloseTo(-1);
		expect(Math.sin(far.yaw)).toBeCloseTo(1);
		expect(far.tilt).toBe(0);
	});

	it("turns a model across a branch only a little towards a camera looking along it", () => {
		const active = onBranch(0, 0);

		const { yaw } = poseFor(ModelOrientation.AcrossBranch, active, vec3(5, 1, 1), { yaw: 0, tilt: 0 });

		expect(Math.cos(yaw)).toBeCloseTo(Math.sin(Math.PI / 12));
		expect(Math.sin(yaw)).toBeCloseTo(-Math.cos(Math.PI / 12));
	});

	it("keeps a front view level and facing the camera", () => {
		const active = onBranch(0, 0.3);

		const pose = poseFor(ModelOrientation.Front, active, vec3(0, 1, 5), { yaw: 1, tilt: 1 });

		expect(pose.yaw).toBeCloseTo(0);
		expect(pose.tilt).toBe(0);
	});

	it("faces a model against a tree towards a camera out on the trail", () => {
		const active = onBranch(0, 0);

		const pose = poseFor(ModelOrientation.AgainstTree, active, vec3(5, 1, 1), { yaw: 0, tilt: 0 });

		expect(pose.yaw).toBeCloseTo(Math.atan2(5, 1));
	});

	it("keeps the tree behind a model against it when the camera looks from the side", () => {
		const active = onBranch(0, 0);

		const pose = poseFor(ModelOrientation.AgainstTree, active, vec3(0, 1, 5), { yaw: 0, tilt: 0 });

		expect(pose.yaw).toBeCloseTo(Math.PI / 4);
	});
});

describe("cameraOnPlusZ", () => {
	it("finds the camera on the +Z side of an unturned model", () => {
		expect(cameraOnPlusZ(0, vec3(0, 0, 0), vec3(1, 1, 3))).toBe(true);
		expect(cameraOnPlusZ(0, vec3(0, 0, 0), vec3(1, 1, -3))).toBe(false);
	});

	it("turns the +Z side with the model's yaw", () => {
		expect(cameraOnPlusZ(Math.PI / 2, vec3(2, 0, 2), vec3(5, 1, 2))).toBe(true);
		expect(cameraOnPlusZ(Math.PI / 2, vec3(2, 0, 2), vec3(-1, 1, 2))).toBe(false);
	});
});
