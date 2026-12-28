import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { AnimationClip } from "three/webgpu";
import { type AnimationAction, AnimationMixer, Group, type Object3D, Quaternion, Vector3 } from "three/webgpu";
import type { DiscoverySettings } from "../../config/schema";
import type { HeightField } from "../../procedural/HeightField";
import { yawAlong } from "../../procedural/yawAlong";
import { smoothstep } from "../../shared/smoothstep";
import type { Vec3 } from "../../shared/vec3";
import { ModelDimension } from "../../types/Assets";
import { ModelOrientation } from "../../types/Discovery";
import { SceneStep } from "../../types/ShelterScene";
import { floorHeight, shelterBody, shelterRadius } from "../shelterLayout";
import { humanBone } from "./airmanRun";
import { findBone, findClip } from "./bones";
import { BusShelter } from "./busShelter";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";

type YowieSettings = DiscoverySettings["yowie"];

const figureOptions: GltfModelOptions = {
	size: 2.3,
	dimension: ModelDimension.Height,
	orientation: ModelOrientation.Front,
	// A person faces +Z, and the figure faces the shelter's opening along +X.
	yaw: Math.PI / 2,
	rim: 0,
};
// Tripo names a clip made from a prompt after the start of the prompt.
export const sitClip = "Sitting hunched on a low bench that is too small for it, elbows";
export const lungeClip = "Starting seated and hunched on a low bench with its head bowed.";
// Where the figure's feet rest as it sits on the bench against the back wall.
const seatX = -0.55;
// Shares of the lunge: the figure is carried out towards the spark as it rises and steps, turning to face it first,
// and its arm reaches for the spark as the hand opens and closes at the end of the clip.
const turnFrom = 0.3;
const turnTo = 0.6;
const travelFrom = 0.45;
const travelTo = 0.85;
const aimFrom = 0.6;
const aimTo = 0.85;
// How far short of the spark, across the ground, the figure stops, so its outstretched hand reaches it.
const handReach = 0.75;
// Under reduced motion the figure stays seated, lifting its head through this share of the clip and raising its hand.
const seatedShare = 0.4;
// Just short of the end, so a clip set to its last moment does not wrap round to its first.
const clipEnd = 0.999;
// A scene in play is removed in the dark soon after the lunge, but the preview page plays its scene for ever, so the
// lunge repeats after holding its end for this long beyond the time the dark would take. The preview's spark stands
// inside the shelter, which a real spark never does, so the figure lunges at a point in front of the opening instead.
const previewHold = 1;
const previewTarget = new Vector3(shelterRadius + 2.5, 1.2, 0);

// A bus shelter with a huge hairy figure hunched on its bench, too big for it. Once the light has rested on it, it lifts
// its head, rises and lunges out at the spark, and its hand closes over it as the light goes out. The director removes
// the whole shelter in the dark.
class YowieShelter implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	readonly body = shelterBody;
	private readonly _shelter: BusShelter;
	private readonly _figure: GltfDiscoveryModel;
	private readonly _root = new Group();
	private readonly _mixer: AnimationMixer;
	private readonly _sit: AnimationAction | null;
	private readonly _lunge: AnimationAction | null;
	private readonly _arm: Object3D | undefined;
	private readonly _hand: Object3D | undefined;
	private readonly _target = new Vector3();
	private readonly _local = new Vector3();
	private readonly _shoulder = new Vector3();
	private readonly _reach = new Vector3();
	private readonly _aim = new Vector3();
	private readonly _turn = new Quaternion();
	private readonly _parent = new Quaternion();
	private readonly _parentInverse = new Quaternion();
	private _ground: HeightField | null = null;

	constructor(figure: GLTF, seed: number, context: ModelContext) {
		this._shelter = new BusShelter(this.group, context.light);
		this._figure = new GltfDiscoveryModel(figure, figureOptions, seed, context.light);
		this._root.add(this._figure.group);
		this.group.add(this._root);
		this._mixer = new AnimationMixer(this._figure.group);
		this._sit = this.action(figure.animations, sitClip);
		this._lunge = this.action(figure.animations, lungeClip);
		this._arm = findBone(this._figure.group, humanBone.rightArm);
		this._hand = findBone(this._figure.group, humanBone.rightHand);
		this.seat();
	}

	settle(ground: HeightField): void {
		this._ground = ground;
		this.seat();
	}

	update(frame: Readonly<VisualFrame>): void {
		const settings = frame.settings.yowie;
		const { scene } = frame;
		if (scene?.step !== SceneStep.Playing) {
			this.sit(frame.motionTime);
			return;
		}

		const cycle = settings.lungeTime + settings.smotherTime + settings.darkTime + previewHold;
		const time = scene.time % cycle;
		this.aimAt(frame.spark);
		this.lunge(Math.min(1, time / settings.lungeTime), smoothstep(0, settings.riseBlend, time), frame.motionTime, settings);
	}

	dispose(): void {
		this._mixer.stopAllAction();
		this._mixer.uncacheRoot(this._figure.group);
		this._shelter.dispose();
		this._figure.dispose();
	}

	private action(clips: readonly AnimationClip[], name: string): AnimationAction | null {
		const clip = findClip(clips, name);
		if (!clip)
			return null;

		const action = this._mixer.clipAction(clip);
		action.play();
		return action;
	}

	private seat(): void {
		this._root.position.set(seatX, floorHeight, 0);
		this._root.rotation.y = 0;
	}

	private sit(time: number): void {
		this.seat();
		this.pose(time, 0, 0);
	}

	// The spark, in the forest's space, unless it stands inside the shelter.
	private aimAt(spark: Readonly<Vec3>): void {
		this.group.updateWorldMatrix(true, false);
		const local = this.group.worldToLocal(this._local.set(spark.x, spark.y, spark.z));
		const inside = Math.hypot(local.x, local.z) < shelterRadius;
		this._target.copy(inside ? previewTarget : local).applyMatrix4(this.group.matrixWorld);
	}

	// Blends the sitting clip at `sitTime`, which loops, into the lunge at `lungeTime`, which holds its end, by `rise`.
	private pose(sitTime: number, lungeTime: number, rise: number): void {
		const sit = this._sit;
		const lunge = this._lunge;
		if (sit) {
			sit.setEffectiveWeight(1 - rise);
			sit.time = sitTime % sit.getClip().duration;
		}
		if (lunge) {
			lunge.setEffectiveWeight(rise);
			lunge.time = Math.min(lungeTime, lunge.getClip().duration * clipEnd);
		}
		this._mixer.update(0);
	}

	// `progress` runs from 0 to 1 over the lunge, and `rise` from 0 to 1 as the sitting clip hands over to it.
	private lunge(progress: number, rise: number, sitTime: number, settings: Readonly<YowieSettings>): void {
		const clipShare = settings.lunge ? progress : progress * seatedShare;
		this.pose(sitTime, clipShare * (this._lunge?.getClip().duration ?? 0), rise);
		this.seat();
		if (settings.lunge)
			this.carry(progress, this._target);
		this.group.updateMatrixWorld(true);
		const aim = settings.lunge ? smoothstep(aimFrom, aimTo, progress) : smoothstep(0, 1, progress);
		this.aimArm(this._target, aim);
	}

	// Carries the figure from its seat to just short of the spark, turning it to face the spark as it goes.
	private carry(progress: number, target: Readonly<Vector3>): void {
		this.group.updateWorldMatrix(true, false);
		const local = this.group.worldToLocal(this._local.copy(target));
		const dx = local.x - seatX;
		const dz = local.z;
		const distance = Math.hypot(dx, dz);
		if (distance === 0)
			return;

		const travel = smoothstep(travelFrom, travelTo, progress) * Math.max(0, distance - handReach) / distance;
		const x = seatX + dx * travel;
		const z = dz * travel;
		const groundY = this.groundAt(x, z);
		this._root.position.set(x, floorHeight + (groundY - floorHeight) * smoothstep(travelFrom, travelTo, progress), z);
		this._root.rotation.y = yawAlong(dx, dz) * smoothstep(turnFrom, turnTo, progress);
	}

	// The ground's height beneath a point in the shelter's space, in that space.
	private groundAt(x: number, z: number): number {
		const ground = this._ground;
		if (!ground)
			return floorHeight;

		const world = this.group.localToWorld(this._local.set(x, 0, z));
		const height = ground.heightAt(world.x, world.z);
		return this.group.worldToLocal(world.set(world.x, height, world.z)).y;
	}

	// Turns the upper arm, on top of the clip's pose, so the hand points at the spark by `weight`.
	private aimArm(target: Readonly<Vector3>, weight: number): void {
		const arm = this._arm;
		const hand = this._hand;
		const parent = arm?.parent;
		if (!arm || !hand || !parent || weight <= 0)
			return;

		arm.getWorldPosition(this._shoulder);
		this._reach.copy(hand.getWorldPosition(this._aim)).sub(this._shoulder).normalize();
		this._aim.copy(target).sub(this._shoulder).normalize();
		this._turn.setFromUnitVectors(this._reach, this._aim);
		this._turn.slerp(identity, 1 - weight);
		parent.getWorldQuaternion(this._parent);
		this._parentInverse.copy(this._parent).invert();
		arm.quaternion.premultiply(this._turn.premultiply(this._parentInverse).multiply(this._parent));
	}
}

const identity = new Quaternion();

export function createYowie(figure: GLTF, seed: number, context: ModelContext): DiscoveryVisual {
	return new YowieShelter(figure, seed, context);
}
