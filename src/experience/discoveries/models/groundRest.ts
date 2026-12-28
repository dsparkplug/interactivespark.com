import { type Object3D, Vector3 } from "three/webgpu";
import type { HeightField } from "../../procedural/HeightField";

const point = new Vector3();
const scale = new Vector3();

// How far the ground lies above a point on the part's parent's level, in world metres.
function rise(parent: Object3D, ground: HeightField, x: number, z: number): number {
	parent.localToWorld(point.set(x, 0, z));
	return ground.heightAt(point.x, point.z) - point.y;
}

// Lifts a part standing away from its model's origin onto the ground beneath it. A part that rests on points spread
// along its parent's X or Z, such as a bike's wheels, is also tipped to the slope between them and lifted to their
// average height. The parent's world matrix must be current, and the parent turned only about the vertical, so a
// rise in world metres becomes one in the parent's space once its scale is divided out.
export function restOnGround(part: Object3D, ground: HeightField, spanX = 0, spanZ = 0): void {
	const parent = part.parent;
	if (!parent)
		return;

	part.position.y = 0;
	part.rotation.x = 0;
	part.rotation.z = 0;
	const metres = parent.getWorldScale(scale).y;
	const { x, z } = part.position;
	let total = 0;
	let samples = 0;
	if (spanX > 0) {
		const front = rise(parent, ground, x + spanX / 2, z);
		const back = rise(parent, ground, x - spanX / 2, z);
		part.rotation.z = Math.atan2(front - back, spanX * metres);
		total += front + back;
		samples += 2;
	}
	if (spanZ > 0) {
		const right = rise(parent, ground, x, z + spanZ / 2);
		const left = rise(parent, ground, x, z - spanZ / 2);
		part.rotation.x = -Math.atan2(right - left, spanZ * metres);
		total += right + left;
		samples += 2;
	}
	part.position.y = (samples > 0 ? total / samples : rise(parent, ground, x, z)) / metres;
}
