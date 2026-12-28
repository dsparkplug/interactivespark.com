import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
	AnimationMixer,
	Box3,
	Group,
	type Material,
	Mesh,
	type MeshStandardMaterial,
	type Object3D,
	SkinnedMesh,
	Sprite,
} from "three/webgpu";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { GlowSpriteMaterial } from "../../materials/GlowSpriteMaterial";
import { spineColour, type SpineColours } from "../../materials/spineColour";
import type { HeightField } from "../../procedural/HeightField";
import { SeededRandom } from "../../procedural/seededRandom";
import { ModelDimension } from "../../types/Assets";
import type { BodyShape, Mirroring, ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { BoneIdle, type BoneMotion } from "./BoneIdle";
import { findBone, findClip, hangFromBone } from "./bones";
import type { DiscoveryVisual, VisualFrame } from "./DiscoveryVisual";
import { EyeShine, type EyeSpec } from "./EyeShine";
import { restOnGround } from "./groundRest";
import { RestPose } from "./RestPose";
import { ThreatPose, type ThreatSpec } from "./ThreatPose";
import { Tongue } from "./Tongue";

// The offset is in metres along the upright model's axes from the bone.
export interface BoneGlow {
	bone: string;
	offset: readonly [number, number, number];
	colour: string;
	size: number;
	intensity: number;
}

export interface GltfModelOptions {
	// Metres along the chosen dimension.
	size: number;
	dimension: ModelDimension;
	orientation: ModelOrientation;
	// Radians about the vertical, turning the model to face +X, the forward direction placement assumes.
	yaw?: number;
	// Tips the model about the forward axis, as a bike resting on a tree.
	lean?: number;
	// The fraction of its height the model stands at, so a possum's hanging tail reaches below its branch.
	footHeight?: number;
	// Metres forward of its middle that the model stands, so a perched bird's tail hangs behind its branch.
	footForward?: number;
	// Metres between two points along X that the model rests on, such as a bike's wheels, so it tips to follow a slope.
	footing?: number;
	// Metres between two points along Z, for a model that lies across the ground rather than along X.
	footingAcross?: number;
	animation?: string;
	// Bends the skeleton once, before the model is measured and its rest pose is kept.
	pose?: (root: Object3D) => void;
	// Bones moved in code, for a skinned model that has no animation clip of its own.
	idle?: readonly BoneMotion[];
	// How strongly the spark's light outlines the model, which a dark, glossy animal needs less of or it looks grey.
	rim?: number;
	glow?: BoneGlow;
	// Recolours spines that the model's texture paints like its fur. The asset build measures them, for the echidna.
	spines?: SpineColours;
	eyes?: EyeSpec;
	// A display the model puts on as the spark comes close.
	threat?: ThreatSpec;
	mirroring?: Mirroring;
}

// `instanceof Mesh` alone types the mesh's material as any.
function isMesh(object: Object3D): object is Mesh {
	return object instanceof Mesh;
}

function isStandardMaterial(material: Material): material is MeshStandardMaterial {
	return "color" in material && "roughness" in material;
}

// A loaded GLB discovery. It is cloned (skeletons included), given the rim-lit discovery material so it catches the
// spark's light like every other discovery, scaled to a real-world height and stood on the origin.
export class GltfDiscoveryModel implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation: ModelOrientation;
	readonly body: BodyShape = { bottom: 0, top: 0, side: 0 };
	readonly mirroring: Mirroring | undefined;
	private readonly _mixer: AnimationMixer;
	private readonly _idle: BoneIdle | null;
	private readonly _rest: RestPose;
	private readonly _threat: ThreatPose | null;
	private readonly _tongue: Tongue | null;
	private readonly _eyes: EyeShine | null;
	private readonly _materials: Material[] = [];
	private readonly _sloped = new Group();
	private readonly _footing: number;
	private readonly _footingAcross: number;
	private _lastTime: number | null = null;
	// Advanced only while the model animates, at the pace of motion, as the mixer is, so a held pose resumes from
	// where it stopped.
	private _idleTime = 0;
	private _posed = false;

	constructor(gltf: GLTF, options: GltfModelOptions, seed: number, light: DiscoveryLight) {
		const random = new SeededRandom(seed);
		this.orientation = options.orientation;
		this.mirroring = options.mirroring;
		this._footing = options.footing ?? 0;
		this._footingAcross = options.footingAcross ?? 0;
		const root: Object3D = clone(gltf.scene);
		this.rematerialise(root, light, options);
		const turned = new Group();
		turned.rotation.y = options.yaw ?? 0;
		turned.add(root);
		const leaning = new Group();
		leaning.add(turned);
		this._sloped.add(leaning);
		this.group.add(this._sloped);
		options.pose?.(root);
		this.fit(root, turned, options);
		leaning.rotation.x = options.lean ?? 0;

		this._mixer = new AnimationMixer(root);
		const clip = options.animation ? findClip(gltf.animations, options.animation) : undefined;
		if (clip) {
			const action = this._mixer.clipAction(clip);
			action.play();
			action.time = random.range(0, clip.duration);
		}

		this._idle = options.idle ? new BoneIdle(root, this.group, options.idle, random.range(0, Math.PI * 2)) : null;
		this._threat = options.threat ? new ThreatPose(root, this.group, options.threat) : null;
		this._rest = new RestPose([...(this._idle?.bones ?? []), ...(this._threat?.bones ?? [])]);
		this._tongue = options.threat?.tongue
			? new Tongue(root, this.group, options.threat.head, options.threat.tongue, light, options.rim)
			: null;
		if (options.glow)
			this.attachGlow(root, options.glow);
		this._eyes = options.eyes ? new EyeShine(root, this.group, options.eyes, random.next()) : null;
	}

	// Only a model with a footing rests on the ground. Any other already stands where it was placed, which for a koala
	// or possum is up a tree, far above the ground. A pooled model reappears calm and at rest, whatever it was doing
	// when last seen, and is posed afresh on its next frame.
	settle(ground: HeightField): void {
		this._threat?.calm();
		this._posed = false;
		this._lastTime = null;
		if (this._footing > 0 || this._footingAcross > 0)
			restOnGround(this._sloped, ground, this._footing, this._footingAcross);
	}

	// A model in darkness that nobody is looking at holds its pose, once it has one, rather than animating unseen. A
	// roused display keeps posing, so it is seen at its true height when the light reaches it and settles back unseen.
	update(frame: Readonly<VisualFrame>): void {
		const delta = this._lastTime === null ? 0 : Math.max(0, frame.time - this._lastTime);
		this._lastTime = frame.time;
		this._threat?.step(delta * frame.motion, frame.roused, frame.spark, frame.settings);
		if (frame.animate || !this._posed || (this._threat?.raised ?? false)) {
			this._rest.restore();
			this._idleTime += delta * frame.motion;
			this._mixer.update(delta * frame.motion);
			this._idle?.update(this._idleTime);
			// The threat display reads the head's posed rotation to hold it level, so it runs after the clip and idle.
			this._threat?.apply(frame.settings);
			this._tongue?.update(frame, this._threat?.level ?? 0);
			this._posed = true;
		}
		this._eyes?.update(frame);
	}

	dispose(): void {
		this._mixer.stopAllAction();
		this._mixer.uncacheRoot(this._mixer.getRoot());
		for (const material of this._materials)
			material.dispose();
		this._eyes?.dispose();
		this._tongue?.dispose();
		this.group.traverse((object) => {
			if (object instanceof SkinnedMesh)
				object.skeleton.dispose();
		});
	}

	private rematerialise(root: Object3D, light: DiscoveryLight, options: GltfModelOptions): void {
		const { rim, spines } = options;
		const converted = new Map<Material, Material>();
		const convert = (material: Material): Material => {
			let replacement = converted.get(material);
			if (!replacement) {
				replacement = isStandardMaterial(material)
					? DiscoveryMaterial.fromStandard(light, material)
					: material;
				// Any other material, such as an unlit one, keeps its own shading and so glows at full brightness in the dark.
				if (replacement === material && import.meta.env.DEV)
					console.warn(`The model keeps a ${material.type}, which the torch and the darkness do not reach.`);
				if (rim !== undefined && replacement instanceof DiscoveryMaterial)
					replacement.rimStrength.value = rim;
				if (spines && replacement instanceof DiscoveryMaterial)
					replacement.colorNode = spineColour(spines);
				converted.set(material, replacement);
				if (replacement !== material)
					this._materials.push(replacement);
			}
			return replacement;
		};

		root.traverse((object) => {
			if (!isMesh(object))
				return;

			const { material } = object;
			object.material = Array.isArray(material) ? material.map(convert) : convert(material);
			// three bounds a skinned mesh by the pose it first had, which an animation can carry it out of while in view.
			if (object instanceof SkinnedMesh)
				object.frustumCulled = false;
		});
	}

	// Scales the model, then moves its turned parent (not the model itself, whose axes are rotated) so the model is
	// centred over the origin and standing on it.
	private fit(root: Object3D, turned: Group, options: GltfModelOptions): void {
		this.group.updateMatrixWorld(true);
		const bounds = new Box3().setFromObject(root);
		const extent = options.dimension === ModelDimension.Height
			? bounds.max.y - bounds.min.y
			: Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
		if (extent > 0)
			root.scale.multiplyScalar(options.size / extent);

		this.group.updateMatrixWorld(true);
		const fitted = new Box3().setFromObject(root);
		const feet = fitted.min.y + (fitted.max.y - fitted.min.y) * (options.footHeight ?? 0);
		turned.position.set(-(fitted.min.x + fitted.max.x) / 2 - (options.footForward ?? 0), -feet, -(fitted.min.z + fitted.max.z) / 2);
		this.body.bottom = fitted.min.y - feet;
		this.body.top = fitted.max.y - feet;
		this.body.side = Math.min(fitted.max.x - fitted.min.x, fitted.max.z - fitted.min.z) / 2;
	}

	private attachGlow(root: Object3D, glow: BoneGlow): void {
		const bone = findBone(root, glow.bone);
		if (!bone)
			return;

		const material = new GlowSpriteMaterial(2);
		material.glowColour.value.set(glow.colour);
		material.glowIntensity.value = glow.intensity;
		this._materials.push(material);
		const sprite = new Sprite(material);
		sprite.frustumCulled = false;
		sprite.scale.setScalar(glow.size);
		hangFromBone(sprite, bone, this.group, glow.offset);
	}
}
