import { Group, Object3D, Sprite, Vector3 } from "three/webgpu";
import { createEyeMaterial, isBlinking } from "../../materials/eyeGlow";
import { findBone, hangFromBone } from "./bones";
import type { VisualFrame } from "./DiscoveryVisual";

// Where a model's eyes are: the point between them, in metres along the upright model's axes, and the distance between
// them. The point is measured from the named bone, which the eyes follow as the head moves, or from the model's base
// when no bone is named. A model that lacks the named bone shows no eyes, as its glow and tongue show nothing.
export interface EyeSpec {
	bone?: string;
	offset: readonly [number, number, number];
	spacing: number;
	colour: string;
	// The eyes' size as a share of the usual size. It also scales how small they may look from far away, and how far in
	// front of the head they are drawn.
	size?: number;
	// False for an animal without eyelids.
	blinks?: boolean;
}

const towardsViewer = 0.15;
const smallestAngle = 0.005;

const anchor = new Vector3();
const toViewer = new Vector3();
const across = new Vector3();
const uprightScale = new Vector3();

// A pair of eyes that catch the light, turned to the viewer and drawn a little towards it so the head does not hide
// them. They are placed in world space and converted into the upright model's space, because a mirrored model reverses
// the turn that an object rotated to face the viewer would get. Fog does not dim them, so they show from a distance.
export class EyeShine {
	private readonly _upright: Object3D;
	private readonly _anchor = new Object3D();
	private readonly _pair = new Group();
	private readonly _material = createEyeMaterial();
	private readonly _eyes: { sprite: Sprite; side: number }[] = [];
	private readonly _spacing: number;
	private readonly _size: number;
	private readonly _blinks: boolean;
	private readonly _blinkPhase: number;
	private readonly _attached: boolean;

	constructor(root: Object3D, upright: Object3D, spec: EyeSpec, blinkPhase: number) {
		this._upright = upright;
		this._spacing = spec.spacing;
		this._size = spec.size ?? 1;
		this._blinks = spec.blinks ?? true;
		this._blinkPhase = blinkPhase;
		this._material.glowColour.value.set(spec.colour);
		this._material.fog = false;
		this._attached = this.attach(root, spec);

		for (const side of [-1, 1]) {
			const sprite = new Sprite(this._material);
			sprite.frustumCulled = false;
			this._pair.add(sprite);
			this._eyes.push({ sprite, side });
		}
		this._pair.visible = false;
		upright.add(this._pair);
	}

	update(frame: Readonly<VisualFrame>): void {
		this._pair.visible = this._attached && frame.eyeshine > 0;
		if (!this._pair.visible)
			return;

		const { eyeIntensity } = frame.settings;
		const eyeSize = frame.settings.eyeSize * this._size;
		this._anchor.getWorldPosition(anchor);
		// The y scale, because a mirrored model's world scale comes back with a negative x.
		const scale = this._upright.getWorldScale(uprightScale).y;
		const distance = Math.hypot(anchor.x - frame.camera.x, anchor.y - frame.camera.y, anchor.z - frame.camera.z);
		const enlarge = Math.max(1, (distance * smallestAngle * this._size) / (eyeSize * scale));
		const worldScale = scale * enlarge;
		// Straight along the line of sight, so the eyes stay over the head on screen when it is seen from above or below.
		toViewer.set(frame.camera.x - anchor.x, frame.camera.y - anchor.y, frame.camera.z - anchor.z).normalize();
		across.set(toViewer.z, 0, -toViewer.x).normalize();
		for (const { sprite, side } of this._eyes) {
			sprite.scale.setScalar(eyeSize * enlarge);
			sprite.position.copy(anchor)
				.addScaledVector(toViewer, towardsViewer * this._size * worldScale)
				.addScaledVector(across, (side * this._spacing * worldScale) / 2);
			this._upright.worldToLocal(sprite.position);
		}
		this._material.glowIntensity.value = eyeIntensity;
		const blinkTime = frame.motionTime + this._blinkPhase * frame.settings.eyeBlinkPeriod;
		const shut = this._blinks && isBlinking(blinkTime, frame.motion, frame.settings);
		this._material.glowOpacity.value = shut ? 0 : frame.eyeshine;
	}

	dispose(): void {
		this._material.dispose();
	}

	private attach(root: Object3D, spec: EyeSpec): boolean {
		if (spec.bone === undefined) {
			this._anchor.position.set(...spec.offset);
			this._upright.add(this._anchor);
			return true;
		}

		const bone = findBone(root, spec.bone);
		if (bone)
			hangFromBone(this._anchor, bone, this._upright, spec.offset);
		return bone !== undefined;
	}
}
