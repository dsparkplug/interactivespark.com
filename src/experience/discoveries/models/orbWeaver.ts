import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Group } from "three/webgpu";
import type { DiscoverySettings } from "../../config/schema";
import { positionSeed } from "../../environment/instanceWriters";
import type { HeightField } from "../../procedural/HeightField";
import { spinWeb, type WebFoot } from "../../procedural/orbWeb";
import { vec3 } from "../../shared/vec3";
import { ModelDimension } from "../../types/Assets";
import { type BodyShape, ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import type { WebSite } from "../../types/WebSite";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";
import { gardenOrbWeaverIdle } from "./idleMotions";
import { OrbWebMesh } from "./OrbWebMesh";
import { plantSpiderFeet, spiderFeet } from "./spiderStance";

// From the tips of its front feet to the tips of its back feet, in metres. It is larger than life, because a spider
// of its real size would be hard to see from the trail.
const span = 0.18;
// The length and width of its body, which the light rules measure, as shares of its span.
const bodyLength = 0.58;
const bodyWidth = 0.35;

const spiderOptions: GltfModelOptions = {
	size: span,
	dimension: ModelDimension.Length,
	orientation: ModelOrientation.Anchor,
	yaw: Math.PI / 2,
	pose: plantSpiderFeet,
	idle: gardenOrbWeaverIdle,
	// It is so small on screen that a full outline would cover its markings.
	rim: 0.2,
	eyes: { bone: "Head", offset: [0.009, 0.002, 0.002], spacing: 0.014, colour: "#d5ead9", size: 0.3, blinks: false },
};

// A second wave, slower than the first, keeps the web's movement from visibly repeating.
const slowWave = 0.43;
const slowShare = 0.5;

// Somewhere to hang a web outside the forest: for the model preview, and for the frame that compiles its material.
const sampleSite: WebSite = {
	hub: vec3(),
	facing: 0,
	radius: 0.31,
	ends: [
		{ x: 0, y: 0.45, z: 0.75, sway: 0 },
		{ x: 0, y: 0.4, z: 0.2, sway: 0 },
		{ x: 0, y: 0.37, z: -0.2, sway: 0 },
		{ x: 0, y: 0.15, z: -0.38, sway: 0 },
		{ x: 0, y: -0.25, z: -0.36, sway: 0 },
		{ x: 0, y: -0.8, z: -0.32, sway: 0 },
	],
	clearance: 0,
	perch: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, length: 0, radius: 0, tint: 0 },
	tree: { along: 0, x: 0, y: 0, z: 0, height: 1, girth: 1, rotation: 0, leanX: 0, leanZ: 0, form: 0, tint: 0 },
	seed: 1,
};

// A garden orb-weaver head down at the hub of its web, with its back out of the side the visitor sees, +X. The web
// hangs from the wood around it, so it keeps its true size whatever the spider's scale.
class OrbWeaver implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	readonly body: BodyShape = {
		bottom: (-span * bodyLength) / 2,
		top: (span * bodyLength) / 2,
		side: (span * bodyWidth) / 2,
	};
	private readonly _spider: GltfDiscoveryModel;
	private readonly _resting = new Group();
	private readonly _web: OrbWebMesh;
	private readonly _feet: readonly WebFoot[];
	private _hung = false;

	constructor(gltf: GLTF, seed: number, light: DiscoveryLight) {
		this._spider = new GltfDiscoveryModel(gltf, spiderOptions, seed, light);
		// Turned a quarter about Z, its head points down and its back out of the web.
		this._feet = spiderFeet(this._spider.group).map(({ x, z }) => ({ y: -x, z }));
		this._resting.rotation.z = -Math.PI / 2;
		this._resting.add(this._spider.group);
		this._web = new OrbWebMesh(light);
		this.group.add(this._resting, this._web.mesh);
	}

	hang(site: Readonly<WebSite>, scale: number, settings: Readonly<DiscoverySettings["web"]>): void {
		const feet = this._feet.map(({ y, z }) => ({ y: y * scale, z: z * scale }));
		this._web.hang(spinWeb(site, feet, settings));
		this._web.mesh.scale.setScalar(1 / scale);
		this._web.material.treePhase.value = positionSeed(site.tree.x, site.tree.z) * Math.PI * 2;
		this._hung = true;
	}

	settle(ground: HeightField): void {
		this._spider.settle(ground);
	}

	update(frame: Readonly<VisualFrame>): void {
		const settings = frame.settings.web;
		if (!this._hung)
			this.hang(sampleSite, 1, settings);
		this._web.material.sync(settings);
		const phase = frame.motionTime * settings.swaySpeed;
		const wave = (Math.sin(phase) + Math.sin(phase * slowWave) * slowShare) / (1 + slowShare);
		this._web.material.swell.value = wave * settings.swayDistance;
		// The web is drawn at its true size inside a scaled group, and the spider moves with it.
		this._resting.position.x = wave * settings.swayDistance * this._web.mesh.scale.x;
		this._spider.update(frame);
	}

	dispose(): void {
		this._spider.dispose();
		this._web.dispose();
	}
}

export function createOrbWeaver(gltf: GLTF, seed: number, context: ModelContext): DiscoveryVisual {
	return new OrbWeaver(gltf, seed, context.light);
}
