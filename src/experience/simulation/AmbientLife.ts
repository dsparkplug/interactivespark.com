import { ambientEyeshineLimit, ambientFlyerLimit, type ExperienceConfig } from "../config/schema";
import { startlesEyes, torchBrightness, type TorchLight } from "../discoveries/reach";
import { SeededRandom } from "../procedural/seededRandom";
import { degreesToRadians } from "../shared/math";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { CameraRig } from "./CameraRig";
import type { ForestStream } from "./ForestStream";
import { lightSample } from "./LightShape";

type AmbientSettings = ExperienceConfig["ambient"];

export interface EyeshineEvent {
	active: boolean;
	x: number;
	y: number;
	z: number;
	age: number;
	life: number;
	warm: boolean;
	seed: number;
}

// One flying fox in a group. The offsets are fractions of the configured scatter, so the visual can scale them live.
export interface FlyerMember {
	delay: number;
	rise: number;
	depth: number;
	seed: number;
}

export interface FlyerEvent {
	active: boolean;
	age: number;
	life: number;
	duration: number;
	count: number;
	startAzimuth: number;
	endAzimuth: number;
	elevation: number;
	members: FlyerMember[];
}

export interface AmbientInput {
	forest: ForestStream;
	rig: CameraRig;
	// The torch, and the brightness on a body that puts its eyes out.
	torch: Readonly<TorchLight>;
	eyeshineBrightness: number;
	moonAzimuth: number;
	moonElevation: number;
}

const eyeHeightMin = 0.25;
const eyeHeightMax = 1.2;
const flyerSpread = 0.45;
const flyerElevationJitter = 0.08;
const viewCosine = 0.75;

// Small unannounced life at the edge of the light: eyes that glint in the dark and vanish if the light reaches
// them, and the occasional flying fox, or a loose group of them, crossing the sky.
export class AmbientLife {
	readonly eyes: EyeshineEvent[];
	readonly flyer: FlyerEvent = {
		active: false,
		age: 0,
		life: 0,
		duration: 0,
		count: 0,
		startAzimuth: 0,
		endAzimuth: 0,
		elevation: 0,
		members: Array.from({ length: ambientFlyerLimit }, () => ({ delay: 0, rise: 0, depth: 0, seed: 0 })),
	};
	private readonly _random: SeededRandom;
	private readonly _sample = lightSample();
	private readonly _candidates: DiscoveryAnchor[] = [];
	private _untilEyes: number;
	private _untilFlyer: number;

	constructor(seed: number, settings: AmbientSettings) {
		this._random = new SeededRandom(seed);
		this.eyes = Array.from({ length: ambientEyeshineLimit }, () => ({
			active: false,
			x: 0,
			y: 0,
			z: 0,
			age: 0,
			life: 0,
			warm: true,
			seed: 0,
		}));
		this._untilEyes = this._random.range(settings.eyeshineIntervalMin, settings.eyeshineIntervalMax);
		this._untilFlyer = this._random.range(settings.flyerIntervalMin, settings.flyerIntervalMax);
	}

	update(input: Readonly<AmbientInput>, dt: number, settings: AmbientSettings): void {
		this.updateEyes(input, dt, settings);
		this.updateFlyer(input, dt, settings);
	}

	private updateEyes(input: Readonly<AmbientInput>, dt: number, settings: AmbientSettings): void {
		let active = 0;
		for (const eyes of this.eyes) {
			if (!eyes.active)
				continue;

			eyes.age += dt;
			const lit = this.fromGlow(input, eyes.x, eyes.z) < settings.eyeshineStartled
				|| this.inTorchlight(input, eyes.x, eyes.y, eyes.z);
			if (eyes.age >= eyes.life || lit)
				eyes.active = false;
			else
				active++;
		}

		this._untilEyes -= dt;
		if (this._untilEyes > 0)
			return;

		this._untilEyes = this._random.range(settings.eyeshineIntervalMin, settings.eyeshineIntervalMax);
		if (active >= settings.eyeshineMaximum)
			return;

		const anchor = this.darkAnchor(input, settings);
		const slot = this.idleEyes();
		if (!anchor || !slot)
			return;

		slot.active = true;
		slot.x = anchor.x;
		slot.y = anchor.y + this._random.range(eyeHeightMin, eyeHeightMax);
		slot.z = anchor.z;
		slot.age = 0;
		slot.life = this._random.range(settings.eyeshineDurationMin, settings.eyeshineDurationMax);
		slot.warm = this._random.chance(settings.eyeshineWarmShare);
		slot.seed = this._random.nextSeed();
	}

	private idleEyes(): EyeshineEvent | null {
		for (const eyes of this.eyes) {
			if (!eyes.active)
				return eyes;
		}
		return null;
	}

	// A ground spot in front of the camera, in the darkness just beyond the light.
	private darkAnchor(input: Readonly<AmbientInput>, settings: AmbientSettings): DiscoveryAnchor | null {
		const { rig, forest } = input;
		const candidates = this._candidates;
		for (let slot = 0; slot < forest.slotCount; slot++) {
			const chunk = forest.chunkAt(slot);
			if (!chunk)
				continue;

			for (const anchor of chunk.anchors) {
				if (anchor.kind !== AnchorKind.Ground && anchor.kind !== AnchorKind.TreeBase)
					continue;

				const fromGlow = this.fromGlow(input, anchor.x, anchor.z);
				if (fromGlow < settings.eyeshineDarkStart || fromGlow > settings.eyeshineDarkEnd)
					continue;

				if (this.inTorchlight(input, anchor.x, anchor.y + (eyeHeightMin + eyeHeightMax) / 2, anchor.z))
					continue;

				const dx = anchor.x - rig.position.x;
				const dz = anchor.z - rig.position.z;
				const length = Math.hypot(dx, dz) || 1;
				if ((dx * rig.forward.x + dz * rig.forward.z) / (length * (Math.hypot(rig.forward.x, rig.forward.z) || 1)) > viewCosine)
					candidates.push(anchor);
			}
		}
		const anchor = candidates.length > 0 ? this._random.pick(candidates) : null;
		candidates.length = 0;
		return anchor;
	}

	// How far a point is from the spark across the ground, as a multiple of the glow's radius.
	private fromGlow(input: Readonly<AmbientInput>, x: number, z: number): number {
		const { glowCentre, glowRadius } = input.torch.shape;
		return Math.hypot(x - glowCentre.x, z - glowCentre.z) / glowRadius;
	}

	// The torch's beam reaches far beyond the dark ring, so eyes it lights are startled and none appear in it.
	private inTorchlight(input: Readonly<AmbientInput>, x: number, y: number, z: number): boolean {
		return startlesEyes(torchBrightness(input.torch, x, y, z, this._sample), input.eyeshineBrightness);
	}

	private updateFlyer(input: Readonly<AmbientInput>, dt: number, settings: AmbientSettings): void {
		const flyer = this.flyer;
		if (flyer.active) {
			flyer.age += dt;
			if (flyer.age >= flyer.life)
				flyer.active = false;
			return;
		}

		this._untilFlyer -= dt;
		if (this._untilFlyer > 0)
			return;

		this._untilFlyer = this._random.range(settings.flyerIntervalMin, settings.flyerIntervalMax);
		const moon = degreesToRadians(input.moonAzimuth);
		const direction = this._random.chance(0.5) ? 1 : -1;
		flyer.active = true;
		flyer.age = 0;
		flyer.duration = settings.flyerDuration;
		flyer.count = this._random.int(settings.flyerCountMin, settings.flyerCountMax);
		flyer.startAzimuth = moon - direction * flyerSpread;
		flyer.endAzimuth = moon + direction * flyerSpread;
		flyer.elevation = degreesToRadians(input.moonElevation) + this._random.range(-flyerElevationJitter, flyerElevationJitter);

		let lastDelay = 0;
		let index = 0;
		for (const member of flyer.members) {
			if (index === flyer.count)
				break;

			// The first flies the centre line and leads; the rest trail behind it and spread around it.
			const leader = index === 0;
			member.delay = leader ? 0 : this._random.range(0, settings.flyerStagger);
			member.rise = leader ? 0 : this._random.range(-1, 1);
			member.depth = leader ? 0 : this._random.range(-1, 1);
			member.seed = this._random.nextSeed();
			lastDelay = Math.max(lastDelay, member.delay);
			index++;
		}
		flyer.life = flyer.duration + lastDelay;
	}
}
