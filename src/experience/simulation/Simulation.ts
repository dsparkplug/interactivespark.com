import type { ExperienceConfig } from "../config/schema";
import { bodyCentre, distanceToBody } from "../discoveries/reach";
import { type Eye, eyesAlong } from "../procedural/discoveryViews";
import { GroundSurface } from "../procedural/GroundSurface";
import { SeededRandom } from "../procedural/seededRandom";
import { TerrainField } from "../procedural/TerrainField";
import { TrailCurve } from "../procedural/TrailCurve";
import { TrailProfile } from "../procedural/TrailProfile";
import { smoothstep } from "../shared/smoothstep";
import { DiscoveryType, isRevealed } from "../types/Discovery";
import type { FixedPlacement } from "../types/FixedPlacement";
import { MovementState } from "../types/MovementState";
import { noPastFinds, type PastFinds } from "../types/PastFinds";
import type { SimulationSnapshot } from "../types/SimulationSnapshot";
import type { Viewport } from "../types/Viewport";
import { type AmbientInput, AmbientLife } from "./AmbientLife";
import { type AttentionInput, AttentionTracker } from "./AttentionTracker";
import { CameraRig, type RigInput } from "./CameraRig";
import { type DirectorInput, DiscoveryDirector } from "./DiscoveryDirector";
import { ForestStream } from "./ForestStream";
import { FrameClock } from "./FrameClock";
import { LookAround } from "./LookAround";
import { MovementStateMachine } from "./MovementStateMachine";
import { PointerTracker } from "./PointerTracker";
import { PulseState } from "./PulseState";
import { Ride } from "./Ride";
import { SparkLight, type SparkLightInput } from "./SparkLight";
import { type SparkInput, SparkMotion } from "./SparkMotion";
import { TrackGlow } from "./TrackGlow";
import { TrackGuide, type TrackInput } from "./TrackGuide";
import { TrailBuffer, type TrailInput } from "./TrailBuffer";
import { TravelController, type TravelInput } from "./TravelController";

const defaultMaxFrameDelta = 0.1;
export const trailSampleSpacing = 0.5;
const initialPointerY = -0.15;
const defaultAspect = 16 / 9;

export interface SimulationOptions {
	// Caps how far one frame can advance time. Test mode raises it so slow, software-rendered browsers still advance
	// in real time.
	maxFrameDelta?: number;
	// The discovery types that may be placed, all of them unless given.
	discoveryTypes?: readonly DiscoveryType[];
	// Places only this discovery, at its spot on every pause, rather than choosing one by the usual rules.
	fixedPlacement?: Readonly<FixedPlacement> | null;
	// What the visitor found on earlier visits, which the bus shelters wait on.
	pastFinds?: Readonly<PastFinds>;
}

// Nothing placed ahead is looked at from further along the trail than the furthest a discovery is placed from the
// spark, as a cue or as a self-lit discovery.
function viewReach({ light, discoveries }: ExperienceConfig): number {
	return Math.max(light.cueFarDistance, discoveries.backgroundDistance * discoveries.sightReach);
}

// The whole interaction loop as plain TypeScript, with no React and no three, ticked once per rendered frame. Each tick
// steers (the pointer against the trail and any discovery decides whether to move), advances the traveller, camera and
// spark, shines the pulse, torch and trail from where the spark now is, and then populates the forest, discoveries and
// ambient life around it. The inputs to each part are allocated once and refilled every tick.
export class Simulation {
	readonly seed: number;
	readonly clock: FrameClock;
	readonly pointer = new PointerTracker(0, initialPointerY);
	readonly movement = new MovementStateMachine();
	readonly travel = new TravelController();
	readonly rig: CameraRig;
	readonly pulse = new PulseState();
	readonly trailCurve: TrailCurve;
	readonly terrain: TerrainField;
	readonly ground: GroundSurface;
	readonly light: SparkLight;
	readonly spark: SparkMotion;
	readonly trail: TrailBuffer;
	readonly forest: ForestStream;
	readonly discoveries: DiscoveryDirector;
	readonly ambient: AmbientLife;
	readonly attention = new AttentionTracker();
	readonly track: TrackGuide;
	readonly trackGlow = new TrackGlow();
	readonly look = new LookAround();
	readonly ride = new Ride();
	private readonly _getConfig: () => ExperienceConfig;
	private readonly _viewport: Viewport;
	private readonly _rigInput: RigInput = {
		distance: 0,
		lateral: 0,
		pointerX: 0,
		pointerY: 0,
		motionScale: 1,
		roll: 0,
		look: 0,
		pitch: 0,
	};
	private readonly _trackInput: TrackInput;
	private readonly _sparkInput: SparkInput;
	private readonly _travelInput: TravelInput = {
		guide: 0,
		approachFactor: 0,
		arrival: 0,
		reverseFactor: 0,
		pointerX: 0,
		isMoving: false,
		braking: false,
		airborne: false,
		backstop: Number.NEGATIVE_INFINITY,
	};
	private readonly _attentionInput: AttentionInput;
	private readonly _lightInput: SparkLightInput;
	private readonly _trailInput: TrailInput;
	private readonly _directorInput: DirectorInput;
	private readonly _eyes: Eye[] = [];
	private readonly _ambientInput: AmbientInput;
	// How strongly travel is guided forward, from 0 to 1, before the ride's or the drag's own speed.
	private _guide = 0;
	private _riding = false;

	constructor(seed: number, getConfig: () => ExperienceConfig, options: SimulationOptions = {}) {
		const config = getConfig();
		this.clock = new FrameClock(options.maxFrameDelta ?? defaultMaxFrameDelta);
		const random = new SeededRandom(seed);
		this.seed = seed;
		this._getConfig = getConfig;
		this._viewport = { aspect: defaultAspect, fov: config.travel.fov };
		this.trailCurve = new TrailCurve(random.fork("trail").seed, {
			windingAmount: config.terrain.windingAmount,
			windingFrequency: config.terrain.windingFrequency,
			sampleSpacing: trailSampleSpacing,
		});
		this.terrain = new TerrainField(random.fork("terrain").seed, config.terrain);
		this.ground = new GroundSurface(
			this.terrain,
			this.trailCurve,
			new TrailProfile(random.fork("singletrack").seed, config.singletrack),
		);
		this.rig = new CameraRig(this.trailCurve, this.ground.ride);
		this.track = new TrackGuide(this.trailCurve, this.ground.ride);
		this._trackInput = { rig: this._rigInput, pointer: this.pointer, viewport: this._viewport };
		this.light = new SparkLight(random.fork("light").seed, config.light);
		this.spark = new SparkMotion(random.fork("spark").seed);
		this._sparkInput = {
			rig: this.rig,
			ground: this.ground.bridged,
			guide: this.pointer,
			viewport: this._viewport,
			time: 0,
			speed: 0,
			coast: 0,
		};
		this.trail = new TrailBuffer(config.trail.maxPoints);
		this.forest = new ForestStream(random.fork("forest").seed, this.ground);
		this.forest.update(0, config);
		this.discoveries = new DiscoveryDirector(
			random.fork("discoveries").seed,
			options.discoveryTypes ?? Object.values(DiscoveryType),
			options.fixedPlacement ?? null,
			options.pastFinds ?? noPastFinds,
		);
		this.ambient = new AmbientLife(random.fork("ambient").seed, config.ambient);
		this._attentionInput = {
			pointer: this.pointer,
			rig: this.rig,
			track: this.track,
			viewport: this._viewport,
			active: null,
			spark: this.spark.position,
			sparkDistance: this.spark.distance,
			lookYaw: 0,
			riding: false,
			drawsTorch: false,
		};
		this._lightInput = {
			state: this.movement.state,
			backingUp: false,
			spark: this.spark.position,
			camera: this.rig.position,
			trail: this.trailCurve,
			ground: this.ground,
			near: 0,
			guided: false,
			time: 0,
			drawnTo: null,
			boost: 0,
			smother: 0,
		};
		this._trailInput = { position: this.spark.position, energy: 0, time: 0, ground: this.ground };
		this._directorInput = {
			time: 0,
			pauseBegan: false,
			travelled: 0,
			investigating: false,
			movement: this.movement,
			forest: this.forest,
			rig: this.rig,
			track: this.track,
			spark: this.spark.position,
			restingSpark: this.spark.resting,
			restingView: this.spark.restingView,
			torch: this.light,
			restingHeading: 0,
			ground: this.ground,
			guided: false,
			viewport: this._viewport,
			eyesAhead: () => {
				const { distance } = this.travel;
				return eyesAlong(this.ground, distance, distance + viewReach(this._getConfig()), this._eyes);
			},
		};
		this._ambientInput = {
			forest: this.forest,
			rig: this.rig,
			torch: this.light,
			eyeshineBrightness: 0,
			moonAzimuth: 0,
			moonElevation: 0,
		};
		// The track guide measures from the rig input the previous tick left, so it is filled before the first tick.
		this.updateRigInput(config);
	}

	get viewport(): Readonly<Viewport> {
		return this._viewport;
	}

	// Whether the visitor has taken charge of the spark, by moving the pointer or by riding. Until then the torch looks
	// down the trail and nothing is placed.
	private get _guided(): boolean {
		return this.pointer.hasInput || this.ride.used;
	}

	// Whether the ride is carrying the visitor along, rather than off or halted at a discovery the pointer rests on.
	get rideGoing(): boolean {
		return this.ride.active && !(this._riding && this.haltedAtDiscovery(this._getConfig()));
	}

	setViewport(aspect: number, fov: number): void {
		if (aspect > 0)
			this._viewport.aspect = aspect;
		this._viewport.fov = fov;
	}

	// No pulse lights the ground while the light is put out.
	triggerPulse(): boolean {
		if (this.discoveries.smother > 0)
			return false;

		return this.pulse.trigger(this.spark.position, this.clock.elapsed, this._getConfig().pulse);
	}

	tick(rawDelta: number): void {
		const config = this._getConfig();
		const dt = this.clock.tick(rawDelta);
		const time = this.clock.elapsed;

		const pauseBegan = this.steer(dt, config);
		this.advance(dt, time, config);
		this.shine(dt, time, config);
		this.populate(dt, time, pauseBegan, config);
	}

	// Reads the pointer against the trail and any discovery, and decides whether the traveller moves. Returns whether a
	// pause began.
	private steer(dt: number, config: ExperienceConfig): boolean {
		const pointer = this.pointer;
		pointer.tick(dt, config.input.velocitySmoothing);
		this.look.update(pointer.x, this._viewport, dt, config.travel);
		this.track.update(this._trackInput, dt, config.travel);
		this.trackGlow.update(this.track, dt, config.spark);

		const attentionInput = this._attentionInput;
		attentionInput.active = this.discoveries.active;
		attentionInput.sparkDistance = this.spark.distance;
		attentionInput.lookYaw = this.look.yaw;
		attentionInput.riding = this.ride.active;
		attentionInput.drawsTorch = this.discoveries.drawsTorch !== null;
		if (this.ride.consumePress() && this.haltedAtDiscovery(config))
			this.attention.passBy();
		const attentionCap = this.attention.update(attentionInput, dt, config);
		if (!config.accessibility.easyMovement)
			this.ride.stop();
		this.chooseDrive(attentionCap, config);

		const movementChanged = this.movement.update(this._guide, dt, config.movement);
		// A slow frame can skip straight past ShortPause, so any change out of Moving begins a pause.
		return movementChanged && this.movement.previousState === MovementState.Moving;
	}

	// Decides what drives travel this frame: the ride, the drag under the brake or the track. The cursor only lands where
	// the drag leaves it, so pointing at a discovery while the ride or the brake drives does not hold travel.
	private chooseDrive(attentionCap: number, config: ExperienceConfig): void {
		const { braking } = this.pointer;
		const { rideSpeed } = config.accessibility;
		const { dragForwardSpeed } = config.travel;
		// The director holds travel while the light is put out, so the traveller stops at once and waits.
		const held = this.discoveries.holdsTravel;
		const arrival = held ? 0 : this.attention.arrival;
		this._riding = this.ride.active && !braking && !held;
		let guide = Math.min(this.track.factor, attentionCap);
		let approach = this.attention.approach;
		let scale = 1;
		if (this._riding) {
			guide = 1;
			approach = 0;
			scale = rideSpeed;
		} else if (braking) {
			guide = dragForwardSpeed > 0 && !held ? this.brakeDragFactor(-1, config) : 0;
			approach = 0;
			scale = dragForwardSpeed;
		}
		this._guide = Math.min(guide, arrival);

		const travelInput = this._travelInput;
		travelInput.guide = this._guide * scale;
		travelInput.approachFactor = Math.min(approach, arrival);
		travelInput.arrival = arrival;
		travelInput.reverseFactor = held ? 0 : this.brakeDragFactor(1, config);
		travelInput.braking = braking && guide === 0;
	}

	// Whether the visitor stands still at a discovery they point at, which limits travel too far for it to start again.
	private haltedAtDiscovery(config: ExperienceConfig): boolean {
		return !this.movement.isMoving && this.attention.arrival < config.movement.moveFactor;
	}

	private advance(dt: number, time: number, config: ExperienceConfig): void {
		const travelInput = this._travelInput;
		travelInput.pointerX = this.pointer.x;
		travelInput.isMoving = this.movement.isMoving;
		travelInput.airborne = this.ground.airborneAt(this.travel.distance);
		travelInput.backstop = this.ground.profile.landingBehind(this.travel.distance, config.travel.reverseLimit);
		this.travel.update(travelInput, dt, config.travel);
		this.ground.setFocus(this.travel.distance);

		this.updateRigInput(config);
		this.rig.update(this._rigInput, dt, config.travel);

		const sparkInput = this._sparkInput;
		sparkInput.time = time;
		sparkInput.speed = this.travel.speed;
		sparkInput.coast = this.travel.coastDistance(config.travel);
		this.spark.update(sparkInput, dt, config.spark);
	}

	private shine(dt: number, time: number, config: ExperienceConfig): void {
		this.pulse.update(dt, config.pulse);

		const lightInput = this._lightInput;
		lightInput.state = this.movement.state;
		lightInput.backingUp = this.travel.backingUp;
		lightInput.near = this.travel.distance + this.spark.distance;
		lightInput.guided = this._guided;
		lightInput.time = time;
		lightInput.drawnTo = this.discoveries.drawsTorch;
		lightInput.boost = this.pulse.strength * config.pulse.lightBoost;
		lightInput.smother = this.discoveries.smother;
		this.light.update(lightInput, dt, config);

		const trailInput = this._trailInput;
		trailInput.energy = this.pointer.speed / config.trail.speedForMax;
		trailInput.time = time;
		this.trail.update(trailInput, config.trail);
	}

	private populate(dt: number, time: number, pauseBegan: boolean, config: ExperienceConfig): void {
		this.forest.update(this.travel.furthest, config);

		const directorInput = this._directorInput;
		directorInput.time = time;
		directorInput.pauseBegan = pauseBegan;
		directorInput.travelled = this.travel.furthest;
		directorInput.investigating = this.attention.investigating;
		directorInput.restingHeading = this.spark.restingHeading;
		directorInput.guided = this._guided;
		this.discoveries.update(directorInput, dt, config);
		if (this._riding && config.accessibility.stopForEyes && this.discoveries.cueWithinPauseReach(directorInput, config))
			this.ride.stopNearEyes();

		const ambientInput = this._ambientInput;
		ambientInput.eyeshineBrightness = config.light.eyeshineBrightness;
		ambientInput.moonAzimuth = config.backdrop.moonAzimuth;
		ambientInput.moonElevation = config.backdrop.moonElevation;
		this.ambient.update(ambientInput, dt, config.ambient);
	}

	private updateRigInput(config: ExperienceConfig): void {
		const input = this._rigInput;
		input.distance = this.travel.distance;
		input.lateral = this.travel.lateral;
		input.pointerX = this.pointer.x;
		input.pointerY = this.pointer.y;
		input.motionScale = config.accessibility.motionScale;
		input.look = this.look.yaw + this.attention.turn;
		input.pitch = this.attention.tilt;
		input.roll = this.ground.bankAt(this.travel.distance) * config.singletrack.cameraRoll * config.accessibility.motionScale;
	}

	// How far the guide has been drawn under the brake, from 0 to 1, downwards for a direction of 1 and upwards for -1.
	private brakeDragFactor(direction: number, config: ExperienceConfig): number {
		const drag = this.pointer.brakeDrag;
		if (drag === null || this.pointer.away)
			return 0;

		const { reverseDeadZone, reverseRange } = config.travel;
		return smoothstep(reverseDeadZone, reverseDeadZone + reverseRange, direction * drag);
	}

	private discoverySnapshot(): SimulationSnapshot["discovery"] {
		const active = this.discoveries.active;
		if (!active)
			return null;

		const screen = { x: 0, y: 0 };
		const onScreen = this.rig.project(active.x, active.y + bodyCentre * active.scale, active.z, this._viewport, screen);
		return {
			type: active.type,
			origin: active.origin,
			phase: active.phase,
			revealed: isRevealed(active),
			distance: distanceToBody(active, active.scale, this.spark.position),
			screen: onScreen ? screen : null,
		};
	}

	snapshot(): SimulationSnapshot {
		const spark = this.spark.position;
		return {
			movementState: this.movement.state,
			stillTime: this.movement.stillTime,
			pointerSpeed: this.pointer.speed,
			guide: this._guide,
			approachFactor: this._travelInput.approachFactor,
			braking: this.pointer.braking,
			riding: this._riding,
			travelDistance: this.travel.distance,
			furthestDistance: this.travel.furthest,
			travelSpeed: this.travel.speed,
			light: { glowRadius: this.light.shape.glowRadius, beamAngle: this.light.beamAngle },
			sparkHeightAboveGround: spark.y - this.ground.heightAt(spark.x, spark.z),
			airborne: this.ground.airborneAt(this.travel.distance),
			pulseActive: this.pulse.active,
			pulseCount: this.pulse.count,
			trailPoints: this.trail.size,
			discovery: this.discoverySnapshot(),
			discoveriesFound: this.discoveries.found,
			smother: this.discoveries.smother,
			placementFailures: { ...this.discoveries.placementFailures },
			investigating: this.attention.investigating,
			eyeshine: this.ambient.eyes.filter((eyes) => eyes.active).length,
			flyerActive: this.ambient.flyer.active,
		};
	}
}
