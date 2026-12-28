import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
	AnimationClip,
	AnimationMixer,
	Box3,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicNodeMaterial,
	type Object3D,
	Shape,
	ShapeGeometry,
	Sprite,
	Vector3,
} from "three/webgpu";
import { ambientFlyerLimit, type ExperienceConfig } from "../config/schema";
import { createEyeMaterial, isBlinking } from "../materials/eyeGlow";
import type { GlowSpriteMaterial } from "../materials/GlowSpriteMaterial";
import { setColour } from "../shared/colour";
import { clamp } from "../shared/math";
import type { Vec3 } from "../shared/vec3";
import type { AmbientLife, EyeshineEvent, FlyerEvent, FlyerMember } from "../simulation/AmbientLife";
import type { CameraRig } from "../simulation/CameraRig";

const eyeSpacing = 0.075;
const flyerDistance = 95;
const batAnimation = "BatArmature|Bat_Flying";
const batTurn = 0.65;
const batWingScale = 1.3;
const batHeadScale = 0.75;
const warmDistance = 4;

const batWing: readonly (readonly [number, number])[] = [
	[0.06, 0.12], [0.3, 0.22], [0.62, 0.26], [1, 0.2], [0.86, 0.02], [0.72, 0.08],
	[0.58, -0.06], [0.42, 0.04], [0.26, -0.08], [0.1, -0.02], [0.05, -0.18],
];

function batShape(): Shape {
	const shape = new Shape();
	shape.moveTo(0, 0.2);
	for (const [x, y] of batWing)
		shape.lineTo(x, y);
	for (const [x, y] of [...batWing].reverse())
		shape.lineTo(-x, y);
	shape.closePath();
	return shape;
}

interface EyePair {
	group: Group;
	eyes: Sprite[];
	material: GlowSpriteMaterial;
}

interface Bat {
	root: Object3D;
	mixer: AnimationMixer;
	started: boolean;
}

// Draws the ambient life that the simulation schedules: glinting eyes in the dark and flying foxes against the sky.
export class AmbientLifeVisual {
	readonly group = new Group();
	private readonly _pairs: EyePair[];
	private readonly _flyerGeometry = new ShapeGeometry(batShape());
	private readonly _flyers: Mesh<ShapeGeometry, MeshBasicNodeMaterial>[];
	private readonly _silhouette: MeshBasicNodeMaterial;
	private _batModel: GLTF | null = null;
	private readonly _bats: Bat[] = [];
	private _batSpan = 1;
	private readonly _toCamera = new Vector3();
	private readonly _side = new Vector3();
	private readonly _forward = new Vector3();
	private _lastTime: number | null = null;
	// Time with each frame's step scaled by motion, so the flap and the blinks slow with reduced motion and never jump.
	private _motionTime = 0;
	private _eyesWarmed = false;
	private _warmedFlyer: Object3D | null = null;

	constructor(poolSize: number) {
		this._pairs = Array.from({ length: poolSize }, () => {
			const material = createEyeMaterial();
			const group = new Group();
			const eyes = [-1, 1].map((side) => {
				const eye = new Sprite(material);
				eye.position.x = (side * eyeSpacing) / 2;
				group.add(eye);
				return eye;
			});
			group.visible = false;
			this.group.add(group);
			return { group, eyes, material };
		});

		this._silhouette = new MeshBasicNodeMaterial({ side: DoubleSide });
		this._silhouette.fog = false;
		this._flyers = Array.from({ length: ambientFlyerLimit }, () => {
			const flyer = new Mesh(this._flyerGeometry, this._silhouette);
			flyer.visible = false;
			flyer.renderOrder = -5;
			flyer.frustumCulled = false;
			this.group.add(flyer);
			return flyer;
		});
	}

	// Replaces the flat silhouettes with the animated bat model, drawn as a black silhouette against the sky.
	applyBatModel(gltf: GLTF): void {
		if (this._batModel)
			return;

		this._batModel = gltf;
		for (const flyer of this._flyers)
			flyer.visible = false;
		this.growBats(1);
	}

	get warmPending(): number {
		const eyes = this._eyesWarmed || this._pairs.length === 0 ? 0 : 1;
		const flyer = this.flyerTarget(0);
		return eyes + (!flyer || this._warmedFlyer === flyer ? 0 : 1);
	}

	update(ambient: AmbientLife, rig: CameraRig, time: number, config: ExperienceConfig, warming: boolean): void {
		const delta = this._lastTime === null ? 0 : Math.max(0, time - this._lastTime) * config.accessibility.motionScale;
		this._lastTime = time;
		this._motionTime += delta;
		for (let index = 0; index < ambient.eyes.length; index++) {
			const pair = this._pairs[index];
			const eyes = ambient.eyes[index];
			if (pair && eyes)
				this.updateEyes(pair, eyes, rig, config);
		}
		setColour(this._silhouette.color, config.palette.flyer);
		this.updateFlyers(ambient.flyer, rig, delta, config);
		if (warming)
			this.warm(rig);
	}

	dispose(): void {
		for (const pair of this._pairs)
			pair.material.dispose();
		this._flyerGeometry.dispose();
		this._silhouette.dispose();
		for (const bat of this._bats) {
			bat.mixer.stopAllAction();
			bat.mixer.uncacheRoot(bat.root);
			this.group.remove(bat.root);
		}
		this._bats.length = 0;
		this._batModel = null;
		this._lastTime = null;
		this._motionTime = 0;
		this._eyesWarmed = false;
		this._warmedFlyer = null;
	}

	// Shows a pair of eyes and a flyer in front of the camera for one frame, so their shaders compile behind the
	// loading screen rather than on their first appearance.
	private warm(rig: CameraRig): void {
		const pair = this._pairs[0];
		if (pair && !this._eyesWarmed) {
			placeAhead(pair.group, rig);
			this._eyesWarmed = true;
		}

		const flyer = this.flyerTarget(0);
		if (flyer && this._warmedFlyer !== flyer) {
			placeAhead(flyer, rig);
			this._warmedFlyer = flyer;
		}
	}

	private flyerTarget(index: number): Object3D | undefined {
		return this._batModel ? this._bats[index]?.root : this._flyers[index];
	}

	// Each bat keeps its own skeleton and mixer for the visit. When the model arrives, bats are cloned up to the configured
	// group size, and more only if that setting is raised.
	private growBats(count: number): void {
		const gltf = this._batModel;
		if (!gltf)
			return;

		while (this._bats.length < Math.min(count, ambientFlyerLimit)) {
			const root = clone(gltf.scene);
			root.traverse((object) => {
				if (object instanceof Mesh) {
					object.material = this._silhouette;
					object.frustumCulled = false;
				}
			});
			// The model is a cartoon bat with a large head on short wings; a flying fox is mostly wing.
			for (const name of ["Wing1L", "Wing1R"])
				root.getObjectByName(name)?.scale.setScalar(batWingScale);
			root.getObjectByName("Head")?.scale.setScalar(batHeadScale);
			if (this._bats.length === 0) {
				root.updateMatrixWorld(true);
				const bounds = new Box3().setFromObject(root);
				this._batSpan = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z) || 1;
			}
			const mixer = new AnimationMixer(root);
			const clip = AnimationClip.findByName(gltf.animations, batAnimation);
			if (clip)
				mixer.clipAction(clip).play();

			root.visible = false;
			this.group.add(root);
			this._bats.push({ root, mixer, started: false });
		}
	}

	private updateEyes(pair: EyePair, eyes: EyeshineEvent, rig: CameraRig, config: ExperienceConfig): void {
		const look = config.discoveries;
		for (const eye of pair.eyes)
			eye.scale.setScalar(look.eyeSize);
		pair.group.visible = eyes.active;
		if (!eyes.active)
			return;

		const settings = config.ambient;
		pair.group.position.set(eyes.x, eyes.y, eyes.z);
		pair.group.lookAt(rig.position.x, eyes.y, rig.position.z);
		const envelope = Math.min(1, eyes.age / settings.eyeshineFadeIn)
			* clamp((eyes.life - eyes.age) / settings.eyeshineFadeOut, 0, 1);
		const blinking = isBlinking(
			this._motionTime + ((eyes.seed % 1000) / 1000) * look.eyeBlinkPeriod,
			config.accessibility.motionScale,
			look,
		);
		setColour(pair.material.glowColour.value, eyes.warm ? settings.eyeshineWarm : settings.eyeshineCool);
		pair.material.glowIntensity.value = settings.eyeshineIntensity;
		pair.material.glowOpacity.value = blinking ? 0 : envelope;
	}

	private updateFlyers(flyer: FlyerEvent, rig: CameraRig, delta: number, config: ExperienceConfig): void {
		const settings = config.ambient;
		this.growBats(Math.max(settings.flyerCountMax, flyer.active ? flyer.count : 0));
		for (let index = 0; index < ambientFlyerLimit; index++) {
			const target = this.flyerTarget(index);
			if (!target)
				continue;

			const member = flyer.members[index];
			const progress = member ? (flyer.age - member.delay) / flyer.duration : -1;
			target.visible = flyer.active && index < flyer.count && progress >= 0 && progress <= 1;
			if (target.visible && member)
				this.updateFlyer(flyer, member, target, this._bats[index], progress, rig, delta, settings);
		}
	}

	private updateFlyer(
		flyer: FlyerEvent,
		member: FlyerMember,
		target: Object3D,
		bat: Bat | undefined,
		progress: number,
		rig: CameraRig,
		delta: number,
		settings: ExperienceConfig["ambient"],
	): void {
		const distance = flyerDistance + member.depth * settings.flyerScatter;
		const sweep = flyer.endAzimuth - flyer.startAzimuth;
		const azimuth = flyer.startAzimuth + sweep * progress;
		const elevation = flyer.elevation
			+ (member.rise * settings.flyerScatter) / flyerDistance
			+ Math.sin(progress * Math.PI * 3 + (member.seed % 7)) * 0.02;
		const horizontal = Math.cos(elevation) * distance;
		const camera = rig.position;
		target.position.set(
			camera.x + Math.sin(azimuth) * horizontal,
			camera.y + Math.sin(elevation) * distance,
			camera.z - Math.cos(azimuth) * horizontal,
		);

		if (bat) {
			const ahead = azimuth + sweep * 0.05;
			bat.root.lookAt(camera.x + Math.sin(ahead) * horizontal, target.position.y, camera.z - Math.cos(ahead) * horizontal);
			this.turnTowards(bat.root, camera);
			bat.root.scale.setScalar(settings.flyerSize / this._batSpan);
			// Each bat starts its wingbeat at a different point, so a group does not flap in step.
			bat.mixer.update(bat.started ? delta : (member.seed % 1000) / 1000);
			bat.started = true;
			return;
		}

		target.lookAt(camera.x, camera.y, camera.z);
		const flap = 0.35 + 0.65 * Math.abs(Math.sin(this._motionTime * settings.flyerFlapSpeed + (member.seed % 7)));
		target.scale.set(settings.flyerSize, settings.flyerSize * flap, settings.flyerSize);
	}

	// Seen side-on, the near wing hides the far one, so the bat turns partly towards the viewer to show both wings.
	private turnTowards(root: Object3D, camera: Vec3): void {
		const toCamera = this._toCamera.set(camera.x, camera.y, camera.z).sub(root.position);
		const side = this._side.set(1, 0, 0).applyQuaternion(root.quaternion);
		const forward = this._forward.set(0, 0, 1).applyQuaternion(root.quaternion);
		root.rotateY(Math.atan2(toCamera.dot(side), toCamera.dot(forward)) * batTurn);
	}
}

function placeAhead(object: Object3D, rig: CameraRig): void {
	const { position, forward } = rig;
	object.position.set(
		position.x + forward.x * warmDistance,
		position.y + forward.y * warmDistance,
		position.z + forward.z * warmDistance,
	);
	object.visible = true;
}
