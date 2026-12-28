import type { ExperienceConfig } from "../config/schema";
import type { HeightField } from "../procedural/HeightField";
import { createNoise1D, type Noise1D } from "../procedural/noise";
import type { TrailCurve, TrailLocation, TrailSample } from "../procedural/TrailCurve";
import { dampAngle, degreesToRadians } from "../shared/math";
import { Spring } from "../shared/Spring";
import { copyVec3, type Vec3 } from "../shared/vec3";
import { MovementState } from "../types/MovementState";
import { type LightShape, lightShape } from "./LightShape";

const flickerFrequency = 2.3;
// How far either side of its estimated place along the trail the spark is looked for. The estimate treats the trail
// as running straight from the camera to the spark, so the span allows for a bend between them.
const searchSpan = 8;

export interface SparkLightInput {
	state: MovementState;
	backingUp: boolean;
	spark: Vec3;
	camera: Vec3;
	trail: TrailCurve;
	ground: HeightField;
	// Roughly how far along the trail the spark is. The spark's place on the trail is searched for around it.
	near: number;
	// Whether the visitor has moved the pointer yet. Until then the beam points down the trail.
	guided: boolean;
	time: number;
	// What the beam turns to in place of the pointer, such as a bus shelter ahead, or null when nothing draws it.
	drawnTo: Readonly<{ x: number; z: number }> | null;
	// Extra intensity, such as from a pulse.
	boost: number;
	// How far the light is put out, from 0 to 1, as by the Yowie's hand.
	smother: number;
}

// The torch written by `settle`, which the discovery rules read as a TorchLight.
export interface SettledTorch {
	readonly shape: LightShape;
	glowIntensity: number;
	beamIntensity: number;
}

export function settledTorch(): SettledTorch {
	return { shape: lightShape(), glowIntensity: 0, beamIntensity: 0 };
}

// A glow round the spark and a beam thrown from it on the given heading, tipped down to pass aimHeight above the
// ground at aimDistance.
function writeTorch(
	shape: LightShape,
	spark: Readonly<Vec3>,
	heading: number,
	glowRadius: number,
	beamAngle: number,
	range: number,
	ground: HeightField,
	settings: Readonly<ExperienceConfig["light"]>,
): void {
	const { origin, direction } = shape;
	copyVec3(shape.glowCentre, spark);
	origin.x = spark.x;
	origin.y = spark.y + settings.height;
	origin.z = spark.z;

	const aimX = spark.x + Math.sin(heading) * settings.aimDistance;
	const aimZ = spark.z + Math.cos(heading) * settings.aimDistance;
	const dx = aimX - origin.x;
	const dy = ground.heightAt(aimX, aimZ) + settings.aimHeight - origin.y;
	const dz = aimZ - origin.z;
	const length = Math.hypot(dx, dy, dz);
	direction.x = dx / length;
	direction.y = dy / length;
	direction.z = dz / length;

	const halfAngle = degreesToRadians(beamAngle * 0.5);
	shape.glowRadius = glowRadius;
	shape.core = settings.core;
	shape.edgeCosine = Math.cos(halfAngle);
	shape.innerCosine = Math.cos(halfAngle * (1 - settings.beamSoftness));
	shape.range = range;
	shape.fullDistance = settings.fullDistance;
	shape.decay = settings.decay;
}

// The spark's light as a torch: a glow round the spark and a beam thrown from it towards the pointer, tipped down to
// meet the ground some way ahead. Pausing widens and shortens the beam and widens the glow. While the traveller backs
// up the light holds, because a growing light pushes the lit ground forwards against the scenery going by.
export class SparkLight {
	readonly shape: LightShape = lightShape();
	private readonly _glowRadius: Spring;
	private readonly _glowIntensity: Spring;
	private readonly _beamAngle: Spring;
	private readonly _beamRange: Spring;
	private readonly _flicker: Noise1D;
	private readonly _location: TrailLocation = { along: 0, lateral: 0 };
	private readonly _sample: TrailSample = { x: 0, z: 0, heading: 0 };
	private _heading = 0;
	private _aimed = false;
	private _glow = 0;
	private _beam = 0;
	private _lit = 1;

	constructor(seed: number, settings: Readonly<ExperienceConfig["light"]>) {
		this._glowRadius = new Spring(settings.glowRadius[MovementState.Moving]);
		this._glowIntensity = new Spring(settings.glowIntensity[MovementState.Moving]);
		this._beamAngle = new Spring(settings.beamAngle[MovementState.Moving]);
		this._beamRange = new Spring(settings.beamRange[MovementState.Moving]);
		this._flicker = createNoise1D(seed);
	}

	// The horizontal direction of the beam, as an angle from +z towards +x.
	get heading(): number {
		return this._heading;
	}

	// The beam's full width in degrees.
	get beamAngle(): number {
		return this._beamAngle.value;
	}

	get glowIntensity(): number {
		return this._glow;
	}

	get beamIntensity(): number {
		return this._beam;
	}

	// How much of the light is left once smothered, which the spark's core and its trail also take.
	get lit(): number {
		return this._lit;
	}

	update(input: Readonly<SparkLightInput>, dt: number, config: Readonly<ExperienceConfig>): void {
		const settings = config.light;
		const { expandRate, contractRate } = settings;
		const { state, backingUp, time, boost } = input;

		if (!backingUp || !this._aimed) {
			this.stepTowards(this._glowRadius, settings.glowRadius[state], expandRate, contractRate, dt);
			this.stepTowards(this._glowIntensity, settings.glowIntensity[state], expandRate, contractRate, dt);
			this.stepTowards(this._beamAngle, settings.beamAngle[state], expandRate, contractRate, dt);
			this.stepTowards(this._beamRange, settings.beamRange[state], expandRate, contractRate, dt);

			const aim = this.aimHeading(input, settings.aimDistance);
			if (this._aimed)
				this._heading = dampAngle(this._heading, aim, settings.turnRate, dt);
			else
				this._heading = aim;
			this._aimed = true;
		}

		const flicker = 1 + this._flicker(time * flickerFrequency) * settings.flicker;
		this._lit = 1 - Math.min(1, Math.max(0, input.smother));
		this._glow = Math.max(0, this._glowIntensity.value * flicker + boost) * this._lit;
		this._beam = settings.beamIntensity * this._lit;
		writeTorch(
			this.shape,
			input.spark,
			this._heading,
			this._glowRadius.value,
			this._beamAngle.value,
			this._beamRange.value,
			input.ground,
			settings,
		);
	}

	private stepTowards(spring: Spring, target: number, expandRate: number, contractRate: number, dt: number): void {
		spring.step(target, target > spring.value ? expandRate : contractRate, dt);
	}

	// Along the view through the spark, which is towards the pointer, unless something draws the beam to it. Until the
	// visitor has moved the pointer, down the trail ahead, keeping the spark's offset from the middle of the trail.
	private aimHeading(input: Readonly<SparkLightInput>, aimDistance: number): number {
		const { spark, camera, trail, near, guided, drawnTo } = input;
		if (drawnTo)
			return Math.atan2(drawnTo.x - spark.x, drawnTo.z - spark.z);
		if (guided)
			return Math.atan2(spark.x - camera.x, spark.z - camera.z);

		const location = trail.locate(spark.x, spark.z, near - searchSpan, near + searchSpan, this._location);
		trail.pointAt(location.along + aimDistance, location.lateral, this._sample);
		return Math.atan2(this._sample.x - spark.x, this._sample.z - spark.z);
	}

	// The torch once a pause has lasted long enough to reach the given state, with the spark at rest at the given
	// point and the beam on the given heading. It leaves out the flicker. It needs nothing from the light's own state, but
	// lives here beside the shape it predicts.
	static settle(
		state: MovementState,
		at: Readonly<Vec3>,
		heading: number,
		ground: HeightField,
		config: Readonly<ExperienceConfig>,
		out: SettledTorch,
	): SettledTorch {
		const settings = config.light;
		writeTorch(
			out.shape,
			at,
			heading,
			settings.glowRadius[state],
			settings.beamAngle[state],
			settings.beamRange[state],
			ground,
			settings,
		);
		out.glowIntensity = settings.glowIntensity[state];
		out.beamIntensity = settings.beamIntensity;
		return out;
	}
}
