import {
	float,
	fract,
	frontFacing,
	modelWorldMatrix,
	mx_noise_float,
	normalWorld,
	positionGeometry,
	positionWorld,
	select,
	smoothstep,
	uniform,
	vec3,
	vec4,
} from "three/tsl";
import {
	AdditiveBlending,
	type BufferGeometry,
	CircleGeometry,
	Color,
	CylinderGeometry,
	DoubleSide,
	Group,
	IcosahedronGeometry,
	Mesh,
	MeshBasicNodeMaterial,
	type Node,
	Sprite,
	Vector3,
} from "three/webgpu";
import { DiscoveryMaterial } from "../../materials/DiscoveryMaterial";
import { GlowSpriteMaterial } from "../../materials/GlowSpriteMaterial";
import { discDistance } from "../../materials/softDisc";
import type { HeightField } from "../../procedural/HeightField";
import { SeededRandom } from "../../procedural/seededRandom";
import { ModelOrientation } from "../../types/Discovery";
import type { DiscoveryLight } from "../../types/DiscoveryLight";
import { campfireDistance, campfireDrift, stoneRing, stoneSize, stoneSpread, tentLength } from "../tentLayout";
import type { DiscoveryVisual, ModelContext, VisualFrame } from "./DiscoveryVisual";
import { restOnGround } from "./groundRest";
import {
	createBeddingGeometry,
	createCanvasGeometry,
	createGroundsheetGeometry,
	createRopeGeometry,
	createTimberGeometry,
	tentHalfWidth,
} from "./tentGeometry";

// How high in the flames the firelight on the tent comes from, how quickly it fades with distance, and how far it
// wraps past the edge of what faces the fire, since the flames are broad and the canvas lets light through.
const firelightHeight = 0.45;
const firelightFade = 0.3;
const firelightWrap = 0.5;
const firelightStrength = 2.8;
const firelightAmbient = 0.5;
const insideShade = 0.4;
const canvasColour = "#b8a07a";
// The canvas is sewn from strips this wide in metres, and dirt splashes this far up it.
const stripWidth = 0.7;
const seamWidth = 0.012;
const splashHeight = 0.35;
const firePoolRadius = 3.2;
const stoneCount = 8;
const emberCount = 10;
const emberRise = 1.6;
const emberSize = 0.035;
const emberDrift = 0.25;
const emberColour = "#ffb060";
const emberIntensity = 6;
const emberFalloff = 1.5;
// The outer, middle and inner flames, with their sizes and heights above the ground in metres.
const flameLayers = [
	{ colour: "#ff6a1a", size: 0.7, height: 0.3 },
	{ colour: "#ffa040", size: 0.5, height: 0.25 },
	{ colour: "#fff0b0", size: 0.25, height: 0.18 },
] as const;
const flameIntensity = 5;
const flameFalloff = 1.8;
const flameSpeedMin = 6;
const flameSpeedMax = 11;

interface Flame {
	sprite: Sprite;
	material: GlowSpriteMaterial;
	baseSize: number;
	speed: number;
	phase: number;
}

interface Ember {
	sprite: Sprite;
	offset: number;
	drift: number;
}

// How brightly the fire lights a surface of the tent, with the fire at a point in the tent's own frame.
function firelight(fire: Vector3): Node<"float"> {
	const towardsFire = modelWorldMatrix.mul(vec4(uniform(fire), 1)).xyz.sub(positionWorld);
	const distance = towardsFire.length();
	const facing = normalWorld.dot(towardsFire).div(distance).add(firelightWrap).div(1 + firelightWrap).max(0);
	return facing.mul(firelightStrength).div(distance.mul(distance).mul(firelightFade).add(1)).add(firelightAmbient);
}

// Weathered canvas: blotchy, with a darker seam between its strips and dirt splashed up from the ground.
function canvasTone(): Node<"float"> {
	const blotches = mx_noise_float(positionGeometry.mul(3.5)).mul(0.14);
	const weave = mx_noise_float(positionGeometry.mul(vec3(40, 14, 40))).mul(0.07);
	const fromSeam = fract(positionGeometry.x.div(stripWidth).add(0.5)).sub(0.5).abs().mul(stripWidth);
	const seam = float(1).sub(smoothstep(seamWidth / 2, seamWidth, fromSeam)).mul(0.25);
	const splash = float(1).sub(smoothstep(0, splashHeight, positionGeometry.y.add(blotches))).mul(0.4);
	return float(0.95).add(blotches).add(weave).sub(seam).mul(float(1).sub(splash));
}

// A canvas ridge tent beside a small campfire, its door facing the trail. The firelight is faked with flame sprites, a
// warm pool on the ground and a glow on the canvas, because adding a real light would recompile every material.
class Tent implements DiscoveryVisual {
	readonly group = new Group();
	readonly orientation = ModelOrientation.Anchor;
	private readonly _geometries: BufferGeometry[] = [];
	private readonly _canvas: DiscoveryMaterial;
	private readonly _timber: DiscoveryMaterial;
	private readonly _rope: DiscoveryMaterial;
	private readonly _groundsheet: DiscoveryMaterial;
	private readonly _bedding: DiscoveryMaterial;
	private readonly _pitch = new Group();
	private readonly _stone: DiscoveryMaterial;
	private readonly _wood: DiscoveryMaterial;
	private readonly _pool: MeshBasicNodeMaterial;
	private readonly _poolStrength = uniform(1);
	private readonly _emberMaterial = new GlowSpriteMaterial(emberFalloff);
	private readonly _flames: Flame[] = [];
	private readonly _embers: Ember[] = [];
	private readonly _fire = new Group();

	constructor(seed: number, light: DiscoveryLight) {
		const random = new SeededRandom(seed);
		const fireZ = random.range(-campfireDrift, campfireDrift);
		const lit = firelight(new Vector3(campfireDistance, firelightHeight, fireZ));
		const tone = canvasTone();
		this._canvas = new DiscoveryMaterial(light, {
			colour: canvasColour,
			roughness: 0.9,
			metalness: 0,
			glow: { colour: "#ff9a4a", intensity: 0.45, shade: lit.mul(tone).mul(select(frontFacing, 1, insideShade)) },
		});
		this._canvas.colorNode = uniform(new Color(canvasColour)).mul(tone);
		this._canvas.side = DoubleSide;
		this._timber = new DiscoveryMaterial(light, {
			colour: "#6b5138",
			roughness: 0.85,
			metalness: 0,
			glow: { colour: "#a85a24", intensity: 0.4, shade: lit },
		});
		this._rope = new DiscoveryMaterial(light, {
			colour: "#c8b48c",
			roughness: 0.9,
			metalness: 0,
			glow: { colour: "#ff9a4a", intensity: 0.2, shade: lit },
		});
		this._groundsheet = new DiscoveryMaterial(light, {
			colour: "#2e3430",
			roughness: 0.8,
			metalness: 0,
			glow: { colour: "#4a3018", intensity: 0.3, shade: lit },
		});
		this._bedding = new DiscoveryMaterial(light, {
			colour: "#3d4a34",
			roughness: 0.8,
			metalness: 0,
			glow: { colour: "#8a6030", intensity: 0.25, shade: lit },
		});
		this._stone = new DiscoveryMaterial(light, {
			colour: "#4a4744",
			roughness: 0.95,
			metalness: 0,
			glow: { colour: "#ff7a2a", intensity: 0.12 },
		});
		this._wood = new DiscoveryMaterial(light, {
			colour: "#3a2a1e",
			roughness: 0.95,
			metalness: 0,
			glow: { colour: "#ff5a1a", intensity: 0.5 },
		});

		this._pitch.add(
			new Mesh(this.track(createCanvasGeometry(seed)), this._canvas),
			new Mesh(this.track(createTimberGeometry(random.fork("timber"))), this._timber),
			new Mesh(this.track(createRopeGeometry()), this._rope),
			new Mesh(this.track(createGroundsheetGeometry()), this._groundsheet),
			new Mesh(this.track(createBeddingGeometry()), this._bedding),
		);
		this.group.add(this._pitch);

		this._fire.position.set(campfireDistance, 0, fireZ);
		this.group.add(this._fire);

		const stoneGeometry = this.track(new IcosahedronGeometry(stoneSize, 0));
		for (let i = 0; i < stoneCount; i++) {
			const angle = (i / stoneCount) * Math.PI * 2 + random.range(-0.2, 0.2);
			const stone = new Mesh(stoneGeometry, this._stone);
			stone.position.set(Math.cos(angle) * stoneRing, 0.04, Math.sin(angle) * stoneRing);
			stone.scale.set(random.range(0.8, stoneSpread), random.range(0.6, 0.9), random.range(0.8, stoneSpread));
			this._fire.add(stone);
		}

		const logGeometry = this.track(new CylinderGeometry(0.045, 0.05, 0.6, 6));
		for (const angle of [0.4, -0.5, 1.6]) {
			const log = new Mesh(logGeometry, this._wood);
			log.rotation.set(0, angle, Math.PI / 2 - 0.25);
			log.position.y = 0.08;
			this._fire.add(log);
		}

		this._pool = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
		this._pool.colorNode = uniform(new Color("#ff8a3a")).mul(this._poolStrength);
		this._pool.opacityNode = float(1).sub(smoothstep(0, 1, discDistance())).pow(2).mul(0.55);
		const pool = new Mesh(this.track(new CircleGeometry(firePoolRadius, 32)), this._pool);
		pool.rotation.x = -Math.PI / 2;
		pool.position.y = 0.03;
		this._fire.add(pool);

		for (const { colour, size, height: flameHeight } of flameLayers) {
			const material = new GlowSpriteMaterial(flameFalloff);
			material.glowColour.value.set(colour);
			material.glowIntensity.value = flameIntensity;
			material.fog = false;
			const sprite = new Sprite(material);
			sprite.position.y = flameHeight;
			this._fire.add(sprite);
			const speed = random.range(flameSpeedMin, flameSpeedMax);
			this._flames.push({ sprite, material, baseSize: size, speed, phase: random.range(0, Math.PI * 2) });
		}

		this._emberMaterial.glowColour.value.set(emberColour);
		this._emberMaterial.glowIntensity.value = emberIntensity;
		for (let i = 0; i < emberCount; i++) {
			const sprite = new Sprite(this._emberMaterial);
			sprite.scale.setScalar(emberSize);
			this._fire.add(sprite);
			this._embers.push({ sprite, offset: random.next(), drift: random.range(-emberDrift, emberDrift) });
		}
	}

	// The tent tips to the slope it is pitched on, so its walls and pegs meet the ground all round. The fire burns a few
	// metres away, so it rests on the ground beneath it rather than at the tent's height, and tips to the slope across
	// its firelight's pool so the pool does not sink into the rising side.
	settle(ground: HeightField): void {
		restOnGround(this._pitch, ground, tentLength, tentHalfWidth * 2);
		restOnGround(this._fire, ground, firePoolRadius, firePoolRadius);
	}

	update({ time, motionTime, motion }: Readonly<VisualFrame>): void {
		const flicker = 0.8 + (Math.sin(time * 9.1) * 0.08 + Math.sin(time * 13.7) * 0.06 + Math.sin(time * 4.3) * 0.06) * motion;
		this._poolStrength.value = flicker;
		this._canvas.glowStrength.value = flicker;
		for (const flame of this._flames) {
			const lick = 0.85 + Math.sin(time * flame.speed + flame.phase) * 0.15 * motion;
			flame.sprite.scale.set(flame.baseSize * (0.9 + (lick - 0.85)), flame.baseSize * lick * 1.3, 1);
			flame.material.glowOpacity.value = flicker;
		}
		for (const ember of this._embers) {
			const progress = (motionTime * 0.35 + ember.offset) % 1;
			ember.sprite.position.set(
				Math.sin(progress * 6 + ember.offset * 20) * 0.15 + ember.drift * progress,
				0.3 + progress * emberRise,
				Math.cos(progress * 5 + ember.offset * 13) * 0.12,
			);
			ember.sprite.visible = progress < 0.92;
		}
		this._emberMaterial.glowOpacity.value = flicker;
	}

	dispose(): void {
		for (const geometry of this._geometries)
			geometry.dispose();
		this._canvas.dispose();
		this._timber.dispose();
		this._rope.dispose();
		this._groundsheet.dispose();
		this._bedding.dispose();
		this._stone.dispose();
		this._wood.dispose();
		this._pool.dispose();
		this._emberMaterial.dispose();
		for (const flame of this._flames)
			flame.material.dispose();
	}

	private track<T extends BufferGeometry>(geometry: T): T {
		this._geometries.push(geometry);
		return geometry;
	}
}

export function createTent(seed: number, context: ModelContext): DiscoveryVisual {
	return new Tent(seed, context.light);
}
