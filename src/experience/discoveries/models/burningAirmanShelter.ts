import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { float, materialColor, mix, mx_noise_float, normalView, positionGeometry, positionViewDirection, smoothstep, uniform, vec3 } from "three/tsl";
import {
	type AnimationAction,
	AnimationMixer,
	Bone,
	Color,
	Group,
	Mesh,
	type Object3D,
	Sprite,
	type SpriteNodeMaterial,
	Vector3,
} from "three/webgpu";
import type { DiscoverySettings } from "../../config/schema";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { FlameSpriteMaterial } from "../../materials/FlameSpriteMaterial";
import { GlowSpriteMaterial } from "../../materials/GlowSpriteMaterial";
import type { HeightField } from "../../procedural/HeightField";
import { SeededRandom } from "../../procedural/seededRandom";
import { yawAlong } from "../../procedural/yawAlong";
import { setColour } from "../../shared/colour";
import { ModelDimension } from "../../types/Assets";
import { ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { type RoutePoint, SceneStep, type ShelterScene } from "../../types/ShelterScene";
import { airmanRunTime, alongRoute, approachFrom, diveFrom, diveTo, routeLength, type RoutePosition } from "../airmanRoute";
import { shelterBody, shelterRadius, windowHigh } from "../shelterLayout";
import { humanBone, type RunClip, runInPlace } from "./airmanRun";
import { findBone, findClip, hangFromBone } from "./bones";
import { BusShelter } from "./busShelter";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { EmberTrail } from "./emberTrail";
import { GltfDiscoveryModel, type GltfModelOptions } from "./GltfDiscoveryModel";

type AirmanSettings = DiscoverySettings["airman"];

const figureOptions: GltfModelOptions = {
	size: 1.8,
	dimension: ModelDimension.Height,
	orientation: ModelOrientation.Front,
	// A person faces +Z, and the figure is steered by its +X.
	yaw: Math.PI / 2,
	rim: 0,
};
// The figure's clip: a panicked run on the spot with its arms flailing, made from a prompt in Tripo, which names the clip
// after the start of the prompt. The model also carries "flee_01" and "run", which travel forward.
export const runClip = "Running on the spot in a desperate panic, as if fleeing while o";

// The figure keeps its own colours, so it still reads as an airman in uniform, and its own flames light them warmly
// from within. Over that, patches of the coat burn brighter, fixed to the cloth, crawling upwards and flickering, and
// its edges glow against the dark. A few spots burn hotter and yellower. Sizes are in metres of the model as built.
const figureShade = 0.8;
const flameColour = "#ff7020";
const hotColour = "#ffc070";
const firelight = "#fff0e0";
const firelit = 0.55;
const fireGlowEdge = 0.4;
const fireGlowPower = 2;
const patchScale = 7;
const patchClimb = 0.9;
const patchShare = 0.5;
// The noise above which the coat burns, and where it is fully alight, so only a few patches burn at once.
const patchFrom = 0.3;
const patchTo = 0.7;
const flickerScale = 19;
const flickerRate = 3.5;
const hotSpots = 0.75;
// Flames rise from these bones, each at a share of the full size, with a soft haze about the body drawn over it and
// round it. None rises from the head, and those on the chest and upper arms are short, so its face and helmet stay
// in view. Those on the body hang a little behind it and stream back as it runs. Those on a limb sit on the limb, part
// way along it, since an offset from its joint would swing out into the air as the limb moves.
const flameBones: readonly { bone: string; size: number; limb: boolean }[] = [
	{ bone: humanBone.hips, size: 1, limb: false },
	{ bone: humanBone.chest, size: 0.5, limb: false },
	{ bone: humanBone.leftArm, size: 0.45, limb: true },
	{ bone: humanBone.rightArm, size: 0.45, limb: true },
	{ bone: humanBone.leftForeArm, size: 0.7, limb: true },
	{ bone: humanBone.rightForeArm, size: 0.7, limb: true },
	{ bone: humanBone.leftThigh, size: 0.9, limb: true },
	{ bone: humanBone.rightThigh, size: 0.9, limb: true },
];
const coreBones: readonly string[] = [humanBone.hips, humanBone.chest];
const flameWidth = 0.28;
const flameHeight = 0.5;
const flameBase = 0.15;
const flameOffset = [-0.16, 0.05, 0] as const;
// Each flame is placed, sized and tipped at random, so the two sides of the body never burn alike. The shifts are in
// metres and the tip in radians either way; a limb's flame sits between these shares of the way along it.
const flameShift = 0.08;
const limbShift = 0.02;
const limbAlongMin = 0.2;
const limbAlongMax = 0.7;
// A limb's flame is drawn this many metres nearer the camera, about the thickness of the limb, so it shows in front.
const limbNearer = 0.15;
const flameSizeMin = 0.7;
const flameSizeMax = 1.3;
const flameTip = 0.35;
const coreGlow = { colour: "#ffb050", size: 1, falloff: 2 };
const flameSpeedMin = 7;
const flameSpeedMax = 13;
// The match struck inside: a dim flicker on the back wall, just above the bench.
const matchPosition = [-(shelterRadius - 0.35), 1.25, 0] as const;
const matchColour = "#ff8a30";
const matchSize = 0.9;
const matchIntensity = 1.2;
const matchFadeTime = 0.4;
// The figure's hips stand this high, and it pivots about them to dive head first in through the window.
const hipHeight = 0.95;
const diveTilt = Math.PI / 2;
// The flames flare up over this long as the figure appears, rather than appearing at full strength.
const flareTime = 0.35;
// Embers are shed from the figure's flames, between its knees and its head.
const emberLow = 0.35;
const emberHigh = 1.7;
const emberSpread = 0.25;
// On the preview page, which plans no route, the figure dives in through the window on the shelter's +Z side and
// runs out of the opening and on.
const previewRoute: readonly RoutePoint[] = [
	{ x: 0, z: approachFrom },
	{ x: 0, z: diveFrom },
	{ x: 0, z: -diveTo },
	{ x: shelterRadius + 0.6, z: 0 },
	{ x: shelterRadius + 4, z: -2 },
	{ x: shelterRadius + 12, z: -6 },
];

interface Flame {
	sprite: Sprite;
	width: number;
	height: number;
	speed: number;
	phase: number;
}

function flicker(time: number, speed: number, phase: number, motion: number): number {
	return 0.85 + (Math.sin(time * speed + phase) * 0.1 + Math.sin(time * speed * 1.7 + phase * 3) * 0.05) * motion;
}

// A bus shelter through which a figure in flames runs once the light reaches inside. A match flickers on the back wall,
// then the figure comes out of the dark beside the shelter, dives in through a side window, and runs out of the opening,
// across the trail ahead of the visitor and into the trees, shedding a trail of embers, and fades as it goes. Its route
// is worked out by the scene runner when the scene starts, so it keeps clear of the forest; the figure runs along it in
// the shelter's own space.
class BurningAirmanShelter implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	readonly body = shelterBody;
	private readonly _shelter: BusShelter;
	private readonly _figure: GltfDiscoveryModel;
	private readonly _runner = new Group();
	private readonly _pivot = new Group();
	private readonly _mixer: AnimationMixer;
	private readonly _run: RunClip | null;
	private readonly _action: AnimationAction | null;
	private readonly _glow = uniform(0);
	private readonly _flameTime = uniform(0);
	private readonly _flameIntensity = uniform(1);
	private readonly _flameMaterials: FlameSpriteMaterial[] = [];
	private readonly _core = new GlowSpriteMaterial(coreGlow.falloff);
	private readonly _flames: Flame[] = [];
	private readonly _matchMaterial = new GlowSpriteMaterial(2);
	private readonly _match = new Sprite(this._matchMaterial);
	private readonly _embers = new EmberTrail();
	private readonly _seed: number;
	private readonly _light: DiscoveryLight;
	private readonly _position: RoutePosition = { x: 0, z: 0, headingX: 1, headingZ: 0 };
	private readonly _local = new Vector3();
	private readonly _ahead = new Vector3();
	private readonly _fire = new Vector3();
	private _ground: HeightField | null = null;
	private _route: readonly RoutePoint[] | null = null;
	private _length = 0;
	// The scene the embers were laid out for, so they are laid out once a run.
	private _laidFor: Readonly<ShelterScene> | null = null;

	constructor(figure: GLTF, seed: number, context: ModelContext) {
		this._seed = seed;
		this._light = context.light;
		this._shelter = new BusShelter(this.group, context.light);
		this._figure = new GltfDiscoveryModel(figure, figureOptions, seed, context.light);
		this._pivot.position.y = hipHeight;
		this._figure.group.position.y = -hipHeight;
		this._pivot.add(this._figure.group);
		this._runner.add(this._pivot);
		this._runner.visible = false;
		this.group.add(this._runner);
		this.setAlight(this._figure.group);
		const clip = findClip(figure.animations, runClip);
		this._run = clip ? runInPlace(clip, this._figure.group) : null;
		this._mixer = new AnimationMixer(this._figure.group);
		this._action = this._run ? this._mixer.clipAction(this._run.clip) : null;
		this._action?.play();

		const random = new SeededRandom(seed);
		for (const material of [this._core, this._matchMaterial])
			material.fog = false;
		this._core.glowColour.value.set(coreGlow.colour);
		this._core.depthTest = false;
		for (const { bone: name, size, limb } of flameBones) {
			const bone = findBone(this._figure.group, name);
			if (!bone)
				continue;

			const seat = limb ? this.alongLimb(bone, random.range(limbAlongMin, limbAlongMax)) : new Vector3(...flameOffset);
			const shift = limb ? limbShift : flameShift;
			seat.add(new Vector3(random.range(-shift, shift), random.range(-shift, shift), random.range(-shift, shift)));
			const sized = size * random.range(flameSizeMin, flameSizeMax);
			this.hangFlame(bone, this.flameMaterial(random, limb ? limbNearer : 0), flameBase, seat, sized, random);
			if (coreBones.includes(name))
				this.hangFlame(bone, this._core, 0.5, new Vector3(...flameOffset), 1, random);
		}

		this._matchMaterial.glowColour.value.set(matchColour);
		this._matchMaterial.glowIntensity.value = matchIntensity;
		this._match.position.set(...matchPosition);
		this._match.scale.setScalar(matchSize);
		this._match.visible = false;
		this.group.add(this._match, this._embers.sprite);
	}

	settle(ground: HeightField): void {
		this._ground = ground;
		this._route = null;
		this._laidFor = null;
		this._runner.visible = false;
		this._match.visible = false;
		this._embers.clear();
		this.putOut();
	}

	update(frame: Readonly<VisualFrame>): void {
		const { scene } = frame;
		const settings = frame.settings.airman;
		const step = scene?.step ?? SceneStep.Playing;
		const time = scene?.time ?? 0;
		this.updateMatch(step, time, frame);
		const preview = !scene || scene.preview === true;
		if (step !== SceneStep.Playing || !(preview || scene.route)) {
			this._runner.visible = false;
			return;
		}

		if (this._laidFor !== scene || !this._route)
			this.layOut(scene, settings);
		// The preview page plays the scene without end, so its run repeats once the embers have died.
		const run = preview ? time % airmanRunTime(this._length, settings) : time;
		const distance = run * settings.runSpeed;
		const fire = Math.max(0, Math.min(1, run / flareTime, (this._length - distance) / settings.fadeDistance));
		this._runner.visible = fire > 0;
		if (!this._runner.visible)
			this.putOut();
		this._embers.clock.value = run;
		this._embers.life.value = settings.emberLife;
		this._embers.fall.value = settings.emberFall;
		this._embers.intensity.value = settings.flameIntensity;
		if (!this._runner.visible)
			return;

		this.place(distance);
		this.dive(distance);
		this.pace(run, distance);
		const burning = fire * flicker(frame.time, 9, 0, frame.motion);
		this._glow.value = burning;
		if (scene)
			this.lightForest(burning, settings);
		this._flameTime.value = frame.motionTime;
		this._flameIntensity.value = settings.flameIntensity * fire;
		this._core.glowIntensity.value = settings.haze * fire;
		for (const flame of this._flames) {
			const lick = flicker(frame.time, flame.speed, flame.phase, frame.motion) * fire;
			flame.sprite.scale.set(flame.width * lick, flame.height * lick, 1);
		}
	}

	dispose(): void {
		this.putOut();
		this._mixer.stopAllAction();
		this._mixer.uncacheRoot(this._figure.group);
		this._shelter.dispose();
		this._figure.dispose();
		for (const material of this._flameMaterials)
			material.dispose();
		this._core.dispose();
		this._matchMaterial.dispose();
		this._embers.dispose();
	}

	// The figure's own materials are lit by its flames, which also burn in patches across them and glow at their edges,
	// all scaled by the flames' strength.
	private setAlight(root: Object3D): void {
		const facing = normalView.dot(positionViewDirection).abs();
		const edge = float(1).sub(facing).pow(fireGlowPower).mul(fireGlowEdge);
		const climbing = positionGeometry.mul(patchScale).sub(vec3(0, this._flameTime.mul(patchClimb), 0));
		const flickering = positionGeometry.mul(flickerScale).add(vec3(0, 0, this._flameTime.mul(flickerRate)));
		const patches = smoothstep(patchFrom, patchTo, mx_noise_float(climbing)).mul(mx_noise_float(flickering).mul(0.35).add(0.75));
		const hot = smoothstep(hotSpots, 1, patches);
		const colour = mix(uniform(new Color(flameColour)), uniform(new Color(hotColour)), hot);
		const lit = materialColor.mul(uniform(new Color(firelight))).mul(firelit);
		const glow = lit.add(colour.mul(edge.add(patches.mul(patchShare)))).mul(this._glow);
		root.traverse((object) => {
			if (!(object instanceof Mesh))
				return;

			const materials: unknown[] = Array.isArray(object.material) ? object.material : [object.material];
			for (const material of materials) {
				if (!(material instanceof DiscoveryMaterial))
					continue;

				material.color.multiplyScalar(figureShade);
				material.addGlow(glow);
			}
		});
	}

	private flameMaterial(random: SeededRandom, nearer: number): FlameSpriteMaterial {
		const material = new FlameSpriteMaterial(this._flameTime, this._flameIntensity, random.range(0, 100), nearer);
		material.rotation = random.range(-flameTip, flameTip);
		this._flameMaterials.push(material);
		return material;
	}

	// `base` is how far up the sprite its anchor on the bone lies, so a flame rises from its bone rather than straddling it.
	private hangFlame(
		bone: Object3D,
		material: SpriteNodeMaterial,
		base: number,
		offset: Vector3,
		size: number,
		random: SeededRandom,
	): void {
		const sprite = new Sprite(material);
		sprite.frustumCulled = false;
		sprite.center.set(0.5, base);
		hangFromBone(sprite, bone, this._figure.group, offset.toArray());
		const flame = material instanceof FlameSpriteMaterial;
		const width = (flame ? flameWidth : coreGlow.size) * size;
		const height = (flame ? flameHeight : coreGlow.size) * size;
		const speed = random.range(flameSpeedMin, flameSpeedMax);
		this._flames.push({ sprite, width, height, speed, phase: random.range(0, Math.PI * 2) });
	}

	// A share of the way from a limb's joint to the next, in the standing figure's space.
	private alongLimb(bone: Object3D, share: number): Vector3 {
		const upright = this._figure.group;
		upright.updateWorldMatrix(true, true);
		const next = bone.children.find((child) => child instanceof Bone);
		if (!next)
			return new Vector3();

		const joint = upright.worldToLocal(bone.getWorldPosition(new Vector3()));
		return upright.worldToLocal(next.getWorldPosition(new Vector3())).sub(joint).multiplyScalar(share);
	}

	// The flames light the forest from the figure's hips. Only a scene in play lights it, not a model drawn once behind
	// the camera to compile it. The field puts the light out each frame, so it dies with the scene.
	private lightForest(burning: number, settings: Readonly<AirmanSettings>): void {
		const field = this._light.field;
		this._pivot.getWorldPosition(this._fire);
		field.firePosition.value.copy(this._fire);
		setColour(field.fireColour.value, settings.fireColour).multiplyScalar(settings.fireLight * burning);
		field.fireReach.value = settings.fireReach;
	}

	// The preview page has no simulation to put the light out, so the figure puts it out itself as it goes.
	private putOut(): void {
		this._light.field.fireColour.value.setScalar(0);
	}

	// The match shows only while the scene stirs, and dies as the figure bursts out.
	private updateMatch(step: SceneStep, time: number, frame: Readonly<VisualFrame>): void {
		let shown = 0;
		if (step === SceneStep.Stirring)
			shown = 1;
		else if (step === SceneStep.Playing)
			shown = Math.max(0, 1 - time / matchFadeTime);
		this._match.visible = shown > 0;
		this._matchMaterial.glowOpacity.value = shown * (flicker(frame.time, 17, 1, frame.motion) - 0.35);
	}

	// Works out the run, in the forest's space, and sheds the embers along it once for the whole run.
	private layOut(scene: Readonly<ShelterScene> | null, settings: Readonly<AirmanSettings>): void {
		this._laidFor = scene;
		this._route = scene?.route ?? this.previewRoute();
		this._length = routeLength(this._route);
		const births = this._embers.births;
		// A run too long for the buffers sheds its embers more thinly, so they still reach its end.
		const runTime = this._length / settings.runSpeed;
		const count = Math.min(Math.floor(settings.emberRate * runTime), births.length / 4);
		const random = new SeededRandom(this._seed);
		for (let index = 0; index < count; index++) {
			const shed = index / count * runTime;
			const at = alongRoute(this._route, shed * settings.runSpeed, this._position);
			const x = at.x + random.range(-emberSpread, emberSpread);
			const z = at.z + random.range(-emberSpread, emberSpread);
			const local = this.toLocal(x, z, random.range(emberLow, emberHigh));
			births.set([local.x, local.y, local.z, shed], index * 4);
		}
		this._embers.commit(count);
	}

	private previewRoute(): RoutePoint[] {
		this.group.updateWorldMatrix(true, false);
		return previewRoute.map(({ x, z }) => {
			const world = this.group.localToWorld(this._local.set(x, 0, z));
			return { x: world.x, z: world.z };
		});
	}

	// Stands the figure on the ground at its distance along the route, facing the way it runs.
	private place(distance: number): void {
		const route = this._route;
		if (!route)
			return;

		const at = alongRoute(route, distance, this._position);
		const ahead = this.toLocal(at.x + at.headingX, at.z + at.headingZ, 0);
		this._ahead.copy(ahead);
		const here = this.toLocal(at.x, at.z, 0);
		this._runner.position.copy(here);
		this._runner.rotation.y = yawAlong(this._ahead.x - here.x, this._ahead.z - here.z);
	}

	// The figure leaps at the window from outside, tipping head first as it rises so its body passes level through it,
	// and rights itself as it comes down to land inside.
	private dive(distance: number): void {
		const leapt = distance - (approachFrom - diveFrom);
		const window = diveFrom - shelterRadius;
		const landing = diveFrom + diveTo;
		let rise = 0;
		if (leapt > 0 && leapt < window)
			rise = Math.sin(leapt / window * Math.PI / 2);
		else if (leapt >= window && leapt < landing)
			rise = Math.cos((leapt - window) / (landing - window) * Math.PI / 2);
		this._pivot.position.y = hipHeight + (windowHigh - hipHeight) * rise;
		this._pivot.rotation.z = -diveTilt * rise;
	}

	// A clip made running forward loops once each time the figure covers the distance it carried it, so the feet keep
	// pace with the ground. One made on the spot plays at its own pace.
	private pace(time: number, distance: number): void {
		const run = this._run;
		if (!run || !this._action)
			return;

		const loops = run.loopDistance > 0 ? distance / run.loopDistance : time / run.clip.duration;
		this._mixer.setTime(loops * run.clip.duration);
	}

	// A point above the ground in the forest's space, in the shelter's own space.
	private toLocal(x: number, z: number, height: number): Vector3 {
		this.group.updateWorldMatrix(true, false);
		const y = (this._ground?.heightAt(x, z) ?? this.group.position.y) + height;
		return this.group.worldToLocal(this._local.set(x, y, z));
	}
}

export function createBurningAirman(figure: GLTF, seed: number, context: ModelContext): DiscoveryVisual {
	return new BurningAirmanShelter(figure, seed, context);
}
