import { type Object3D, Quaternion, SkinnedMesh, Vector3 } from "three/webgpu";
import { findBone } from "./bones";

const legNumbers = [1, 2, 3, 4];
const sides = ["Left", "Right"];
// A vertex belongs to a foot when at least this much of its weight is the foot's bone.
const mostlyWeighted = 0.5;
const up = new Vector3(0, 1, 0);

interface Leg {
	shin: Object3D;
	foot: Object3D;
}

function legsOf(root: Object3D): Leg[] {
	return sides.flatMap((side) => legNumbers.flatMap((leg): Leg[] => {
		const shin = findBone(root, `${side}Shin${leg}`);
		const foot = findBone(root, `${side}Foot${leg}`);
		return shin && foot ? [{ shin, foot }] : [];
	}));
}

// `instanceof SkinnedMesh` alone types the mesh's geometry as any.
function isSkinnedMesh(object: Object3D): object is SkinnedMesh {
	return object instanceof SkinnedMesh;
}

// A skinned mesh reads its place in the world only in updateMatrixWorld, which leaves out the parents.
function updatePose(root: Object3D): void {
	root.updateWorldMatrix(true, false);
	root.updateMatrixWorld(true);
}

// The vertex of a foot furthest from its joint, in the world and as posed.
function tipOf(root: Object3D, foot: Object3D): Vector3 {
	const joint = foot.getWorldPosition(new Vector3());
	const tip = joint.clone();
	const point = new Vector3();
	let furthest = 0;
	root.traverse((object) => {
		if (!isSkinnedMesh(object))
			return;

		const bone = object.skeleton.bones.findIndex((candidate) => candidate === foot);
		const { position, skinIndex, skinWeight } = object.geometry.attributes;
		if (bone < 0 || !position || !skinIndex || !skinWeight)
			return;

		for (let vertex = 0; vertex < position.count; vertex++) {
			let weight = 0;
			for (let slot = 0; slot < skinIndex.itemSize; slot++) {
				if (skinIndex.getComponent(vertex, slot) === bone)
					weight += skinWeight.getComponent(vertex, slot);
			}
			if (weight < mostlyWeighted)
				continue;

			object.localToWorld(object.getVertexPosition(vertex, point));
			const distance = point.distanceTo(joint);
			if (distance > furthest) {
				furthest = distance;
				tip.copy(point);
			}
		}
	});
	return tip;
}

// The tips of a spider's eight feet as posed, in an upright model's space.
export function spiderFeet(upright: Object3D): Vector3[] {
	updatePose(upright);
	return legsOf(upright).map(({ foot }) => upright.worldToLocal(tipOf(upright, foot)));
}

// Bends each leg at its knee until its foot is level with the lowest, so all eight rest on one flat web. The model's
// back legs reach out behind its body, well above the other feet.
export function plantSpiderFeet(root: Object3D): void {
	updatePose(root);
	const legs = legsOf(root).map(({ shin, foot }) => ({ shin, tip: tipOf(root, foot) }));
	const floor = Math.min(...legs.map(({ tip }) => tip.y));
	const turn = new Quaternion();
	const intoParent = new Quaternion();
	for (const { shin, tip } of legs) {
		if (!shin.parent)
			continue;

		const knee = shin.getWorldPosition(new Vector3());
		const reach = tip.clone().sub(knee);
		const length = reach.length();
		const raise = Math.asin(Math.max(-1, (floor - knee.y) / length)) - Math.asin(reach.y / length);
		shin.parent.getWorldQuaternion(intoParent).invert();
		const axis = reach.cross(up).normalize().applyQuaternion(intoParent);
		shin.quaternion.premultiply(turn.setFromAxisAngle(axis, raise));
	}
	updatePose(root);
}
