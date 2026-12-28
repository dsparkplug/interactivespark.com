import {
	ArrowHelper,
	Box3,
	type Camera,
	Color,
	GridHelper,
	Group,
	Mesh,
	type Object3D,
	PerspectiveCamera,
	Vector3,
} from "three/webgpu";
import type { AssetLibrary } from "../assets/AssetLibrary";
import type { DiscoverySettings, ExperienceConfig } from "../config/schema";
import type { DiscoveryVisual, VisualFrame } from "../discoveries/models/DiscoveryVisual";
import { createDiscoveryVisual, discoveryVariantCount } from "../discoveries/models/registry";
import type { SparkField } from "../materials/SparkField";
import { tanHalfFov } from "../shared/math";
import { vec3 } from "../shared/vec3";
import type { DiscoveryType } from "../types/Discovery";
import { SceneStep, type ShelterScene } from "../types/ShelterScene";

export interface PreviewOptions {
	scales: readonly number[];
	eyeshine: boolean;
	threat: boolean;
}

const spacing = 2.4;
const previewLight = vec3(0, 2, 6);
const columns = 5;
// A single species stands in a row, its copies half as far apart again as the largest one is wide, and the camera
// backs off until the whole row fits with some margin.
const rowGap = 1.5;
const frameMargin = 1.3;
// With ?threat, a point standing in for the spark circles the models at this radius and height, in metres.
const threatOrbit = 1.6;
const threatHeight = 0.5;
const threatOrbitSpeed = 0.4;

interface PreviewSlot {
	type: DiscoveryType;
	variant: number;
	scale: number;
}

// Bounds of a model not yet on the stage, from its meshes as posed, without its glow sprites. Only updateMatrixWorld
// refreshes a skinned mesh's bindMatrixInverse. updateWorldMatrix leaves it out of date, and a moved or scaled model
// is then measured as if it had been moved or scaled twice.
function posedBounds(model: Object3D, out: Box3): Box3 {
	model.updateMatrixWorld(true);
	out.makeEmpty();
	model.traverse((object) => {
		if (object instanceof Mesh)
			out.expandByObject(object, true);
	});
	return out;
}

export class PreviewStage {
	readonly group = new Group();
	private readonly _models = new Group();
	private readonly _visuals: DiscoveryVisual[] = [];
	private readonly _placed = new Set<number>();
	private readonly _ready = new Set<string>();
	private readonly _slots: readonly PreviewSlot[];
	private readonly _row: boolean;
	private readonly _threat: boolean;
	private readonly _largestScale: number;
	private readonly _grid = new GridHelper(40, 40, 0x666666, 0x333333);
	private readonly _arrows: ArrowHelper[] = [];
	private readonly _frame: VisualFrame;
	// A bus shelter's scene plays from the start, so its preview shows it under way.
	private readonly _scene: ShelterScene = { step: SceneStep.Playing, time: 0, preview: true };
	private readonly _bounds = new Box3();
	private readonly _rowBounds = new Box3();
	private readonly _centre = new Vector3();
	private readonly _size = new Vector3();
	private _rowSpacing = 0;
	private _reframe = false;

	constructor(types: readonly DiscoveryType[], options: Readonly<PreviewOptions>, settings: Readonly<DiscoverySettings>) {
		const { scales, eyeshine, threat } = options;
		this._frame = {
			time: 0,
			motionTime: 0,
			eyeshine: 1,
			animate: true,
			motion: 1,
			camera: new Vector3(),
			spark: new Vector3(),
			roused: 0,
			scene: this._scene,
			settings,
		};
		this._threat = threat;
		this._slots = types.flatMap((type) => Array.from(
			{ length: discoveryVariantCount(type) },
			(_, variant) => scales.map((scale) => ({ type, variant, scale })),
		).flat());
		this._row = types.length === 1;
		this._largestScale = Math.max(...scales);
		this._frame.eyeshine = eyeshine ? 1 : 0;
		this.group.add(this._grid, this._models);
	}

	// The forest places a discovery only once its models and textures have settled, and the preview waits the same way.
	markReady(type: DiscoveryType, variant: number): void {
		this._ready.add(`${type}/${variant}`);
	}

	// Lights every model fully (the spark field's reach is set huge) and frames them from a fixed camera, or fits a
	// single species' row to the view.
	update(field: SparkField, assets: AssetLibrary, config: Readonly<ExperienceConfig>, camera: Camera, time: number): void {
		const settings = config.discoveries;
		field.applySphere(previewLight, 1000, config.light.core);
		field.time.value = time;
		field.applyOutline(settings);
		this._slots.forEach(({ type, variant, scale }, index) => {
			if (this._placed.has(index))
				return;

			if (!this._ready.has(`${type}/${variant}`))
				return;

			const visual = createDiscoveryVisual(type, variant, { light: field.discoveryLight(type), assets });
			visual.group.scale.setScalar(scale);
			this.position(visual, index);
			if (this._row)
				this._rowBounds.union(posedBounds(visual.group, this._bounds));
			const arrow = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(0, 0.02, 0), 0.6, new Color("#ff3030").getHex());
			visual.group.add(arrow);
			this._arrows.push(arrow);
			this._models.add(visual.group);
			this._visuals.push(visual);
			this._placed.add(index);
			this._reframe = true;
		});
		this.aim(camera);
		this._frame.time = time;
		this._frame.motionTime = time;
		this._scene.time = time;
		this._frame.settings = settings;
		this._frame.camera = camera.position;
		if (this._threat) {
			this._frame.roused = 1;
			this._frame.spark.x = Math.sin(time * threatOrbitSpeed) * threatOrbit;
			this._frame.spark.y = threatHeight;
			this._frame.spark.z = Math.cos(time * threatOrbitSpeed) * threatOrbit;
		}
		for (const visual of this._visuals)
			visual.update(this._frame);
	}

	// Leaves the stage empty, so a stage used again after its effect cleanup places every model afresh.
	dispose(): void {
		for (const visual of this._visuals) {
			this._models.remove(visual.group);
			visual.dispose();
		}
		for (const arrow of this._arrows)
			arrow.dispose();
		this._grid.dispose();
		this._visuals.length = 0;
		this._arrows.length = 0;
		this._placed.clear();
		this._rowBounds.makeEmpty();
		this._rowSpacing = 0;
		this._reframe = false;
	}

	private position(visual: DiscoveryVisual, index: number): void {
		if (!this._row) {
			const column = index % columns;
			const row = Math.floor(index / columns);
			const gap = spacing * Math.max(1, this._largestScale);
			visual.group.position.set((column - (columns - 1) / 2) * gap, 0, -row * gap);
			return;
		}

		if (this._rowSpacing === 0) {
			posedBounds(visual.group, this._bounds).getSize(this._size);
			this._rowSpacing = (Math.max(this._size.x, this._size.z) / visual.group.scale.x) * this._largestScale * rowGap;
		}
		visual.group.position.set((index - (this._slots.length - 1) / 2) * this._rowSpacing, 0, 0);
	}

	private aim(camera: Camera): void {
		if (!this._row) {
			camera.position.set(0, 2.6, 7.5);
			camera.lookAt(0, 0.5, -1.5);
			return;
		}
		if (!this._reframe || !(camera instanceof PerspectiveCamera))
			return;

		this._reframe = false;
		this._rowBounds.getCenter(this._centre);
		this._rowBounds.getSize(this._size);
		const reach = Math.max(this._size.y, this._size.x / camera.aspect) / 2;
		const distance = (reach * frameMargin) / tanHalfFov(camera) + this._size.z / 2;
		camera.position.set(this._centre.x, this._centre.y + this._size.y * 0.15, this._centre.z + distance);
		camera.lookAt(this._centre);
	}
}
