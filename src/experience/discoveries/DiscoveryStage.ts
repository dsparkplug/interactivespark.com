import { Group, type Object3D } from "three/webgpu";
import type { AssetLibrary } from "../assets/AssetLibrary";
import type { DiscoverySettings, ExperienceConfig } from "../config/schema";
import type { SparkField } from "../materials/SparkField";
import type { HeightField } from "../procedural/HeightField";
import { smoothstep } from "../shared/smoothstep";
import { copyVec3, type Vec3, vec3 } from "../shared/vec3";
import { lightSample } from "../simulation/LightShape";
import { type ActiveDiscovery, type BodyShape, DiscoveryPhase, type DiscoveryType, isDeparting, Mirroring } from "../types/Discovery";
import { cameraOnPlusZ, type ModelPose, poseFor } from "./modelPose";
import type { DiscoveryVisual, VisualFrame } from "./models/DiscoveryVisual";
import { createDiscoveryVisual, discoveryVariantCount, discoveryVariantFor } from "./models/registry";
import {
	distanceToBody,
	eyeshineDistance,
	eyeshineFor,
	eyeshineUnderTorch,
	findingBrightness,
	pointBody,
	type TorchLight,
	torchOnBody,
} from "./reach";

type LightSettings = ExperienceConfig["light"];

const warmBehindCamera = 5;
const warmAfter = 2;
const warmSpacing = 0.25;

interface StageView {
	position: Vec3;
	forward: Vec3;
}

// What the stage needs each frame from the simulation and the configuration.
export interface StageInput {
	active: Readonly<ActiveDiscovery> | null;
	view: StageView;
	spark: Vec3;
	torch: Readonly<TorchLight>;
	light: Readonly<LightSettings>;
	settings: Readonly<DiscoverySettings>;
	motion: number;
	time: number;
	loading: boolean;
}

interface PoolEntry {
	type: DiscoveryType;
	variant: number;
}

// Holds the model for the current discovery, swapping it imperatively so the frame loop never needs React state.
// A cue can appear mid-travel, where compiling shaders would stutter, so each model is drawn once out of sight behind
// the camera and then pooled, and a species is ready only once every variant has been drawn. See "Compile behind the
// loading screen" in docs/conventions/RENDERING.md.
export class DiscoveryStage {
	readonly group = new Group();
	private readonly _field: SparkField;
	private readonly _assets: AssetLibrary;
	private readonly _ground: HeightField;
	private readonly _pool = new Map<string, DiscoveryVisual>();
	private readonly _toWarm: PoolEntry[] = [];
	private _frame: VisualFrame | null = null;
	private readonly _torchSample = lightSample();
	private readonly _pose: ModelPose = { yaw: 0, tilt: 0 };
	private readonly _onReady: (type: DiscoveryType, body: Readonly<BodyShape>) => void;
	private readonly _bodies = new Map<DiscoveryType, BodyShape>();
	private readonly _warmed = new Map<DiscoveryType, Set<number>>();
	private _visual: DiscoveryVisual | null = null;
	private _warming: DiscoveryVisual | null = null;
	private _warmingEntry: PoolEntry | null = null;
	private _firstTime: number | null = null;
	private _lastTime: number | null = null;
	private readonly _unculled: Object3D[] = [];
	private readonly _unhidden: Object3D[] = [];
	private _lastWarm = Number.NEGATIVE_INFINITY;
	private _id = 0;

	constructor(
		field: SparkField,
		assets: AssetLibrary,
		ground: HeightField,
		onReady: (type: DiscoveryType, body: Readonly<BodyShape>) => void,
	) {
		this._field = field;
		this._assets = assets;
		this._ground = ground;
		this._onReady = onReady;
	}

	// Queues a species' model for building and shader compilation once its assets have loaded.
	prepare(type: DiscoveryType, variant: number): void {
		this._toWarm.push({ type, variant });
	}

	get warmPending(): number {
		return this._toWarm.length;
	}

	update(input: Readonly<StageInput>): void {
		const { active, view, spark, light, settings, time } = input;
		const frame = this.frameFor(settings);
		if (this._lastTime !== null)
			frame.motionTime += Math.max(0, time - this._lastTime) * input.motion;
		this._lastTime = time;
		this.finishWarming();
		if ((active?.id ?? 0) !== this._id)
			this.replace(active, view.position, settings);
		else
			this.warmNext(view, time, input.loading, frame);

		if (!active || !this._visual)
			return;

		const distance = distanceToBody(active, active.scale, spark);
		frame.time = time;
		// The torch shows the body as it puts the eyes out, so the animal stirs once its eyes begin to fade. The beam
		// shows it from far off, so the threat display answers the spark coming close instead.
		const onBody = torchOnBody(input.torch, active.x, active.y, active.z, active.scale, active.body, this._torchSample);
		const shown = eyeshineUnderTorch(onBody, findingBrightness(active.type, light, settings));
		frame.eyeshine = eyeshineFor(distance, eyeshineDistance(light), settings) * shown * active.eyeshineLeft;
		frame.roused = 1 - smoothstep(light.threatFullDistance, light.threatDistance, distance);
		frame.animate = shown < 1 || (active.phase !== DiscoveryPhase.Unnoticed && !isDeparting(active));
		frame.motion = input.motion;
		frame.scene = active.scene ?? null;
		copyVec3(frame.camera, view.position);
		copyVec3(frame.spark, spark);
		this._visual.update(frame);
	}

	dispose(): void {
		for (const visual of this._pool.values()) {
			this.group.remove(visual.group);
			visual.dispose();
		}
		this._pool.clear();
		this._toWarm.length = 0;
		this._warmed.clear();
		this._bodies.clear();
		this._unculled.length = 0;
		this._unhidden.length = 0;
		this._visual = null;
		this._warming = null;
		this._warmingEntry = null;
		this._id = 0;
		this._firstTime = null;
		this._lastTime = null;
		this._lastWarm = Number.NEGATIVE_INFINITY;
		this._frame = null;
	}

	private frameFor(settings: Readonly<DiscoverySettings>): VisualFrame {
		this._frame ??= {
			time: 0,
			motionTime: 0,
			eyeshine: 0,
			animate: false,
			motion: 1,
			camera: vec3(),
			spark: vec3(),
			roused: 0,
			scene: null,
			settings,
		};
		this._frame.settings = settings;
		return this._frame;
	}

	private replace(active: Readonly<ActiveDiscovery> | null, camera: Vec3, settings: Readonly<DiscoverySettings>): void {
		if (this._visual)
			this._visual.group.visible = false;
		this._visual = null;
		this._id = active?.id ?? 0;
		if (!active)
			return;

		const visual = this.acquire(active.type, discoveryVariantFor(active.type, active.seed));
		const group = visual.group;
		group.position.set(active.x, active.y, active.z);
		group.scale.setScalar(active.scale);
		const pose = poseFor(visual.orientation, active, camera, this._pose);
		group.rotation.set(0, pose.yaw, pose.tilt, "YZX");
		if (visual.mirroring && cameraOnPlusZ(pose.yaw, active, camera) !== (visual.mirroring === Mirroring.ShowPlusZ))
			group.scale.z = -active.scale;
		group.visible = true;
		if (active.web)
			visual.hang?.(active.web, active.scale, settings.web);
		group.updateWorldMatrix(true, true);
		visual.settle(this._ground);
		group.updateWorldMatrix(true, true);
		this._visual = visual;
	}

	// Each variant is built once and pooled, so it looks and moves the same each time it appears.
	private acquire(type: DiscoveryType, variant: number): DiscoveryVisual {
		const key = poolKey(type, variant);
		const pooled = this._pool.get(key);
		if (pooled)
			return pooled;

		const visual = createDiscoveryVisual(type, variant, { light: this._field.discoveryLight(type), assets: this._assets });
		visual.group.visible = false;
		this.group.add(visual.group);
		this._pool.set(key, visual);
		return visual;
	}

	// Draws one newly loaded model for a frame behind the camera, where it is clipped away but still compiled. Warming
	// waits for the forest to settle and then takes one model at a time, a few frames apart, so it neither crowds the
	// first frames nor stalls a frame with several compilations.
	private warmNext(view: StageView, time: number, loading: boolean, frame: VisualFrame): void {
		this._firstTime ??= time;
		if (!loading && (time - this._firstTime < warmAfter || time - this._lastWarm < warmSpacing))
			return;

		const next = this._toWarm.shift();
		if (!next)
			return;

		if (this._pool.has(poolKey(next.type, next.variant))) {
			this.warmed(next);
			return;
		}

		const visual = this.acquire(next.type, next.variant);
		const group = visual.group;
		group.position.set(
			view.position.x - view.forward.x * warmBehindCamera,
			view.position.y,
			view.position.z - view.forward.z * warmBehindCamera,
		);
		group.scale.setScalar(1);
		group.visible = true;
		group.traverse((object) => {
			if (!object.frustumCulled)
				return;

			object.frustumCulled = false;
			this._unculled.push(object);
		});
		group.updateWorldMatrix(true, true);
		this.measureBody(next.type, visual.body);
		frame.time = time;
		frame.eyeshine = 1;
		frame.animate = true;
		copyVec3(frame.camera, view.position);
		frame.roused = 0;
		frame.scene = null;
		visual.update(frame);
		// A part that is hidden until something happens, such as a tongue, is shown for this frame so it compiles too.
		group.traverse((object) => {
			if (object.visible)
				return;

			object.visible = true;
			this._unhidden.push(object);
		});
		this._warming = visual;
		this._warmingEntry = next;
		this._lastWarm = time;
	}

	// A warmed model is culled and hides its parts as usual on later appearances.
	private finishWarming(): void {
		if (this._warming)
			this._warming.group.visible = false;
		if (this._warmingEntry)
			this.warmed(this._warmingEntry);
		this._warming = null;
		this._warmingEntry = null;
		for (const object of this._unculled)
			object.frustumCulled = true;
		this._unculled.length = 0;
		for (const object of this._unhidden)
			object.visible = false;
		this._unhidden.length = 0;
	}

	private warmed({ type, variant }: PoolEntry): void {
		const variants = this._warmed.get(type) ?? new Set<number>();
		this._warmed.set(type, variants);
		if (variants.has(variant))
			return;

		variants.add(variant);
		if (variants.size === discoveryVariantCount(type))
			this._onReady(type, this._bodies.get(type) ?? pointBody);
	}

	// Every variant of a species counts towards one body: the lowest bottom, the highest top and the narrowest side, so
	// each light rule's points stay on the body whichever variant is shown.
	private measureBody(type: DiscoveryType, measured: Readonly<BodyShape> | undefined): void {
		if (!measured)
			return;

		const known = this._bodies.get(type);
		this._bodies.set(type, known ? {
			bottom: Math.min(known.bottom, measured.bottom),
			top: Math.max(known.top, measured.top),
			side: Math.min(known.side, measured.side),
		} : { ...measured });
	}
}

function poolKey(type: DiscoveryType, variant: number): string {
	return `${type}/${variant}`;
}
