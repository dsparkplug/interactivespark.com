import { Bone, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { RestPose } from "./RestPose";

describe("RestPose", () => {
	it("puts each bone back to the rotation it had when the pose was taken", () => {
		const neck = new Bone();
		neck.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), 0.4);
		const rest = neck.quaternion.clone();
		const pose = new RestPose([neck]);
		neck.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 1.2);

		pose.restore();

		expect(neck.quaternion.angleTo(rest)).toBeLessThan(1e-6);
	});

	it("restores a bone that two layers both move to its one rest rotation", () => {
		const head = new Bone();
		head.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.3);
		const rest = head.quaternion.clone();
		const pose = new RestPose([head, head]);
		head.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 1);

		pose.restore();

		expect(head.quaternion.angleTo(rest)).toBeLessThan(1e-6);
	});
});
