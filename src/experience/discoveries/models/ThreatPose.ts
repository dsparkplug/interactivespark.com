import { Matrix4, type Object3D, Quaternion, Vector3 } from "three/webgpu";
import type { DiscoverySettings } from "../../config/schema";
import { yawAlong } from "../../procedural/yawAlong";
import { damp } from "../../shared/Spring";
import type { Vec3 } from "../../shared/vec3";
import { boneDirection, findBone } from "./bones";
import { stepThreat, turnTowards } from "./threatMotion";
import type { TongueSpec } from "./Tongue";

export interface BoneShare {
	bone: string;
	share: number;
}

// Lift shares are radians of pitch at full alarm, positive raising the end of the bone furthest from the model's
// root, so bones near the anchor rise and the neck bends back down. Turn shares split the turn towards the spark
// along the neck. The head itself is held at its idle pose, turned by the full turn, so it stays level however the
// neck curves, and it is where the turn is measured from and a tongue, if there is one, hangs.
export interface ThreatSpec {
	head: string;
	lift: readonly BoneShare[];
	turn: readonly BoneShare[];
	tongue?: TongueSpec;
}

interface ThreatBone {
	bone: Object3D;
	parent: Object3D;
	depth: number;
	lift: number;
	liftAxis: Vector3;
	turn: number;
}

// Below this level the display looks the same as rest, so a model in darkness can stop posing.
const restLevel = 0.001;
const up = new Vector3(0, 1, 0);
const rotation = new Quaternion();
const below = new Quaternion();
const headPose = new Quaternion();
const vertical = new Vector3();
const turnAxis = new Vector3();
const sparkLocal = new Vector3();
const uprightInverse = new Matrix4();

// A threat display for a skinned model, such as a snake lifting its forebody and turning to face the spark as it
// comes close. Everything is worked out in the upright model's own frame, from the bones' local rotations, so a
// mirrored model turns the same way as one that is not. The turn is about the true vertical, found each frame once
// the bones above have been posed, so a raised neck swings round at the height it was lifted to.
export class ThreatPose {
	private readonly _upright: Object3D;
	private readonly _bones: ThreatBone[] = [];
	private readonly _headBone: Object3D | null = null;
	private readonly _head = new Vector3();
	private readonly _facing: number = 0;
	private _level = 0;
	private _turn = 0;

	constructor(root: Object3D, upright: Object3D, spec: ThreatSpec) {
		this._upright = upright;
		upright.updateWorldMatrix(true, true);
		uprightInverse.copy(upright.matrixWorld).invert();
		for (const { bone: name, share } of spec.lift) {
			const entry = this.threatBone(root, name);
			if (!entry)
				continue;

			entry.lift = share;
			const parentInverse = rotationBelow(upright, entry.parent, below).invert();
			entry.liftAxis.copy(boneDirection(entry.bone))
				.transformDirection(uprightInverse)
				.cross(up)
				.normalize()
				.applyQuaternion(parentInverse);
		}
		for (const { bone: name, share } of spec.turn) {
			const entry = this.threatBone(root, name);
			if (entry)
				entry.turn = share;
		}
		const head = this.threatBone(root, spec.head)?.bone;
		this._bones.sort((a, b) => a.depth - b.depth);
		if (head) {
			this._headBone = head;
			upright.worldToLocal(head.getWorldPosition(this._head));
			const facing = boneDirection(head).transformDirection(uprightInverse);
			this._facing = yawAlong(facing.x, facing.z);
		}
	}

	get level(): number {
		return this._level;
	}

	get turn(): number {
		return this._turn;
	}

	get bones(): Object3D[] {
		return this._bones.map(({ bone }) => bone);
	}

	get raised(): boolean {
		return this._level > restLevel;
	}

	calm(): void {
		this._level = 0;
		this._turn = 0;
	}

	step(dt: number, roused: number, spark: Vec3, settings: Readonly<DiscoverySettings>): void {
		this._level = stepThreat(this._level, roused, dt, settings);
		this._upright.updateWorldMatrix(true, false);
		this._upright.worldToLocal(sparkLocal.set(spark.x, spark.y, spark.z));
		const target = turnTowards(
			sparkLocal.x - this._head.x,
			sparkLocal.z - this._head.z,
			this._facing,
			settings.threatTurn,
		) * this._level;
		this._turn = damp(this._turn, target, settings.threatTurnRate, dt);
	}

	// Adds the display to the bones' pose, which the owner restores to rest first (see RestPose). Bones are posed from
	// the root outwards, so each turn axis is found in a parent already lifted and turned. The head's pose is read
	// first and put back afterwards with the turn, since lifts about the different axes of a curved neck do not cancel.
	apply(settings: Readonly<DiscoverySettings>): void {
		const head = this._headBone;
		if (head)
			rotationBelow(this._upright, head, headPose);
		this._upright.updateWorldMatrix(true, false);
		vertical.copy(up).transformDirection(uprightInverse.copy(this._upright.matrixWorld).invert());
		const lift = this._level * settings.threatLift;
		for (const entry of this._bones) {
			if (entry.lift !== 0)
				entry.bone.quaternion.premultiply(rotation.setFromAxisAngle(entry.liftAxis, entry.lift * lift));
			if (entry.turn !== 0) {
				turnAxis.copy(vertical).applyQuaternion(rotationBelow(this._upright, entry.parent, below).invert());
				entry.bone.quaternion.premultiply(rotation.setFromAxisAngle(turnAxis, entry.turn * this._turn));
			}
		}
		if (head?.parent) {
			headPose.premultiply(rotation.setFromAxisAngle(vertical, this._turn));
			head.quaternion.copy(rotationBelow(this._upright, head.parent, below).invert()).multiply(headPose);
		}
	}

	private threatBone(root: Object3D, name: string): ThreatBone | null {
		const bone = findBone(root, name);
		const parent = bone?.parent;
		if (!bone || !parent)
			return null;

		let entry = this._bones.find((candidate) => candidate.bone === bone);
		if (!entry) {
			entry = { bone, parent, depth: depthOf(bone), lift: 0, liftAxis: new Vector3(), turn: 0 };
			this._bones.push(entry);
		}
		return entry;
	}
}

function depthOf(object: Object3D): number {
	let depth = 0;
	for (let parent = object.parent; parent; parent = parent.parent)
		depth++;
	return depth;
}

// The rotation from an object's frame to an ancestor's, from the local rotations in between. Unlike a world
// quaternion it stays a true rotation when the ancestor is mirrored.
function rotationBelow(ancestor: Object3D, object: Object3D, out: Quaternion): Quaternion {
	out.identity();
	for (let current: Object3D | null = object; current && current !== ancestor; current = current.parent)
		out.premultiply(current.quaternion);
	return out;
}
