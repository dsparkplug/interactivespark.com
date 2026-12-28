import { Bone, Group, Quaternion, Vector3 } from "three/webgpu";
import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../../test/configs";
import { frame } from "../../../test/frames";
import { type Vec3, vec3 } from "../../shared/vec3";
import { RestPose } from "./RestPose";
import { ThreatPose, type ThreatSpec } from "./ThreatPose";

const settings = defaultConfig.discoveries;
const segment = 0.2;

const spec: ThreatSpec = {
	head: "Head",
	lift: [{ bone: "Front1", share: 0.4 }, { bone: "Front2", share: -0.4 }],
	turn: [{ bone: "Front2", share: 0.4 }],
};

// A snake's forebody lying along +X: a root at the origin and a chain of three bones running forward to the head.
// Bends turn each bone about the vertical, for a body that curves as it lies.
function forebody(bends: readonly number[] = [0, 0, 0]): { model: Group; root: Bone; head: Bone } {
	const model = new Group();
	const root = new Bone();
	model.add(root);
	let parent: Bone = root;
	for (const [index, name] of ["Front1", "Front2", "Head"].entries()) {
		const bone = new Bone();
		bone.name = name;
		if (parent !== root)
			bone.position.set(segment, 0, 0);
		bone.rotation.y = bends[index] ?? 0;
		parent.add(bone);
		parent = bone;
	}
	model.updateMatrixWorld(true);
	return { model, root, head: parent };
}

interface Display {
	threat: ThreatPose;
	pose: () => void;
}

// Poses the display as its owner does each frame, from the rest pose.
function poser(threat: ThreatPose): () => void {
	const rest = new RestPose(threat.bones);
	return () => {
		rest.restore();
		threat.apply(settings);
	};
}

function threatOn(model: Group): Display {
	const threat = new ThreatPose(model, model, spec);
	return { threat, pose: poser(threat) };
}

function rouse({ threat, pose }: Display, spark: Vec3, seconds: number): void {
	for (let elapsed = 0; elapsed < seconds; elapsed += frame)
		threat.step(frame, 1, spark, settings);
	pose();
}

function headPosition(model: Group, head: Bone): Vector3 {
	model.updateMatrixWorld(true);
	return head.getWorldPosition(new Vector3());
}

function headFacing(model: Group, head: Bone): Vector3 {
	model.updateMatrixWorld(true);
	return new Vector3(1, 0, 0).applyQuaternion(head.getWorldQuaternion(new Quaternion()));
}

function headUp(model: Group, head: Bone): Vector3 {
	model.updateMatrixWorld(true);
	return new Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new Quaternion()));
}

describe("ThreatPose", () => {
	it("lifts the head off the ground and holds it level when fully roused", () => {
		const { model, head } = forebody();
		const display = threatOn(model);

		rouse(display, vec3(5, 0, 0), 5);

		expect(headPosition(model, head).y).toBeGreaterThan(0.05);
		expect(Math.abs(headFacing(model, head).y)).toBeLessThan(1e-6);
	});

	it("holds the head level on a neck that curves as it lies", () => {
		const { model, head } = forebody([0.4, -0.5, 0.3]);
		const display = threatOn(model);

		rouse(display, vec3(5, 0, 0), 5);

		expect(headPosition(model, head).y).toBeGreaterThan(0.05);
		expect(headUp(model, head).y).toBeCloseTo(1, 6);
	});

	it("rears a mirrored model as the mirror image of one that is not", () => {
		const plain = forebody();
		const mirrored = forebody();
		const plainThreat = threatOn(plain.model);
		const mirroredThreat = threatOn(mirrored.model);
		mirrored.model.scale.z = -1;

		rouse(plainThreat, vec3(2 * segment, 0, -3), 5);
		rouse(mirroredThreat, vec3(2 * segment, 0, 3), 5);

		const expected = headPosition(plain.model, plain.head).multiply(new Vector3(1, 1, -1));
		expect(headPosition(mirrored.model, mirrored.head).distanceTo(expected)).toBeLessThan(1e-6);
	});

	it("turns the head towards a spark to one side", () => {
		const { model, head } = forebody();
		const display = threatOn(model);

		rouse(display, vec3(2 * segment, 0, -3), 5);

		expect(headFacing(model, head).z).toBeLessThan(-0.5);
	});

	it("keeps a raised head at the same height as it turns towards the spark", () => {
		const ahead = forebody();
		const aside = forebody();
		rouse(threatOn(ahead.model), vec3(5, 0, 0), 5);

		rouse(threatOn(aside.model), vec3(2 * segment, 0, -3), 5);

		expect(headPosition(aside.model, aside.head).y).toBeCloseTo(headPosition(ahead.model, ahead.head).y, 6);
	});

	it("keeps a head that already faces the spark pointing at it, however the model's root is turned", () => {
		const { model, root, head } = forebody();
		root.rotation.y = -Math.PI / 2;
		model.updateMatrixWorld(true);
		const display = threatOn(model);

		rouse(display, vec3(0, 0, 5), 5);

		expect(display.threat.turn).toBeCloseTo(0, 6);
		expect(headFacing(model, head).z).toBeGreaterThan(0.99);
	});

	it("lies back at rest once calmed", () => {
		const { model, head } = forebody();
		const display = threatOn(model);
		const rest = headPosition(model, head);
		rouse(display, vec3(2 * segment, 0, -3), 5);

		display.threat.calm();
		display.pose();

		expect(headPosition(model, head).distanceTo(rest)).toBeLessThan(1e-9);
	});

	it("starts each pose from rest so the display does not accumulate", () => {
		const { model, head } = forebody();
		const display = threatOn(model);
		rouse(display, vec3(5, 0, 0), 5);
		const first = headPosition(model, head);

		display.pose();

		expect(headPosition(model, head).distanceTo(first)).toBeLessThan(1e-9);
	});
});
