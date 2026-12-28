import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type BufferGeometry, ConeGeometry, CylinderGeometry, Group, Matrix4, Mesh, type Object3D, Vector3 } from "three/webgpu";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { boneDirection, findBone, hangFromBone } from "./bones";
import type { VisualFrame } from "./DiscoveryVisual";
import { tongueExtension } from "./threatMotion";

// Mouth is where the tongue leaves the head, in metres along the upright model's axes from the head bone, as an
// EyeSpec's offset is. Length is the tongue fully out, in metres.
export interface TongueSpec {
	mouth: readonly [number, number, number];
	length: number;
	colour: string;
}

// The tongue's shape, as fractions of its length, radians, and metres across. As in photographs of the snake, the
// stem dips below the line of the head and the long forks curve back upwards. It is drawn a little thicker than a
// real tongue so it still reads at the distance the snake is seen from.
const stemFraction = 0.55;
const stemRadius = 0.003;
const tipRadius = 0.0015;
const tineSpread = 0.25;
const tineLift = 0.55;
const droop = 0.35;
const sides = 6;
const hidden = 0.01;

const forward = new Vector3(1, 0, 0);
const up = new Vector3(0, 1, 0);

// A forked tongue that flicks out of the mouth, pointing straight ahead with a slight dip whatever the tilt of the head
// bone. It hangs from the head bone so it follows the head, and its length scales from nothing to full as it flicks.
// Its bursts are timed from the moment the animal is roused enough to flick, so the first starts from the mouth.
export class Tongue {
	private readonly _mesh: Mesh;
	private readonly _material: DiscoveryMaterial;
	private _since: number | null = null;

	constructor(root: Object3D, upright: Object3D, head: string, spec: TongueSpec, light: DiscoveryLight, rim: number | undefined) {
		this._material = new DiscoveryMaterial(light, { colour: spec.colour, roughness: 0.35, metalness: 0 });
		if (rim !== undefined)
			this._material.rimStrength.value = rim;
		this._mesh = new Mesh(tongueGeometry(spec.length), this._material);
		this._mesh.visible = false;
		const bone = findBone(root, head);
		if (!bone)
			return;

		upright.updateWorldMatrix(true, true);
		const ahead = boneDirection(bone).transformDirection(new Matrix4().copy(upright.matrixWorld).invert()).setY(0).normalize();
		const side = ahead.clone().cross(up).normalize();
		const pivot = new Group();
		pivot.quaternion.setFromUnitVectors(forward, ahead.clone().applyAxisAngle(side, -droop));
		pivot.add(this._mesh);
		hangFromBone(pivot, bone, upright, spec.mouth);
	}

	update(frame: Readonly<VisualFrame>, level: number): void {
		if (level < frame.settings.tongueFrom || frame.motion === 0)
			this._since = null;
		else
			this._since ??= frame.motionTime;
		const extension = this._since === null ? 0 : tongueExtension(frame.motionTime - this._since, level, frame.settings);
		this._mesh.visible = extension > hidden;
		this._mesh.scale.x = Math.max(extension, hidden);
	}

	dispose(): void {
		this._mesh.geometry.dispose();
		this._material.dispose();
	}
}

// A round stem along +X from the mouth, splitting into two tapering tines that spread sideways and curve upwards.
function tongueGeometry(length: number): BufferGeometry {
	const stemLength = length * stemFraction;
	const tineLength = length - stemLength;
	const stem = new CylinderGeometry(tipRadius * 1.2, stemRadius, stemLength, sides, 1);
	stem.rotateZ(-Math.PI / 2);
	stem.translate(stemLength / 2, 0, 0);
	const tines = [-1, 1].map((sign) => {
		const tine = new ConeGeometry(tipRadius, tineLength, sides, 1);
		tine.rotateZ(-Math.PI / 2);
		tine.translate(tineLength / 2, 0, 0);
		tine.rotateY(sign * tineSpread);
		tine.rotateZ(tineLift);
		tine.translate(stemLength, 0, 0);
		return tine;
	});
	const parts = [stem, ...tines];
	const merged = mergeGeometries(parts);
	for (const part of parts)
		part.dispose();
	return merged;
}
