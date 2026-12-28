import { describe, expect, it } from "vitest";
import { cueingConfig, defaultConfig, eagerConfig, noPlants, withConfig } from "../../test/configs";
import { treeAnimals, typesOn } from "../../test/discoveryTypes";
import { emptyChunk } from "../../test/forestChunks";
import { frame, runFrames, runSimulation, runUntil } from "../../test/frames";
import { flatGround } from "../../test/ground";
import { holdOnTrack, pointAway, steerOnTrack, travelThenPause } from "../../test/guideSpark";
import { firstSeedThat } from "../../test/seeds";
import { stageDiscovery } from "../../test/stageDiscovery";
import { slowTestTimeout } from "../../test/timeouts";
import type { ExperienceConfig } from "../config/schema";
import { mothLeavingTime } from "../discoveries/bogongMoths";
import { discoveryDefinitions } from "../discoveries/definitions";
import {
	bodyCentre,
	distanceToBody,
	eyeshineDistance,
	eyeshineFor,
	torchBrightness,
	torchOnBody,
	torchOnWholeBody,
} from "../discoveries/reach";
import { facesOpening, shelterBody } from "../discoveries/shelterLayout";
import { tanHalfFov } from "../shared/math";
import { vec3 } from "../shared/vec3";
import {
	type ActiveDiscovery,
	AnchorKind,
	type DiscoveryAnchor,
	DiscoveryOrigin,
	DiscoveryPhase,
	DiscoveryType,
	isDeparting,
	isRevealed,
	shelterTypes,
} from "../types/Discovery";
import type { FixedPlacement } from "../types/FixedPlacement";
import { MovementState } from "../types/MovementState";
import { SceneStep } from "../types/ShelterScene";
import { type DirectorInput, DiscoveryDirector } from "./DiscoveryDirector";
import { lightSample, sampleLight } from "./LightShape";
import { scenePace, waitingScene } from "./shelterScenes";
import { Simulation } from "./Simulation";
import { settledTorch, SparkLight } from "./SparkLight";

const cameraHeight = 1.15;
const sparkHeight = 1;
const sparkAhead = 2;
const travelSpeed = 6;
// Straight down the trail from the spark's starting point, inside the cue band.
const cueAhead = 20;
const awayHeading = 0.8;

function groundAnchor(x: number, z: number): DiscoveryAnchor {
	return { kind: AnchorKind.Ground, x, y: 0, z, facing: 0, along: z, fromTrail: Math.abs(x) };
}

// Ground anchors every metre near the spark's starting point, too near to be a cue, where a pause can place a
// discovery beside the beam.
function nearAnchors(): DiscoveryAnchor[] {
	const anchors: DiscoveryAnchor[] = [];
	for (let x = -8; x <= 8; x++) {
		for (let z = sparkAhead + 1; z <= sparkAhead + 10; z++)
			anchors.push(groundAnchor(x, z));
	}
	return anchors;
}

function forestOf(anchors: DiscoveryAnchor[]): DirectorInput["forest"] {
	const chunk = emptyChunk(0, { start: -1000, end: 1000, anchors });
	return { slotCount: 1, chunkAt: () => chunk };
}

// The director on its own, on level ground with a fixed list of anchors, seen from a camera looking along +z. The
// torch is the one `SparkLight.settle` predicts for the movement state, rather than one easing towards it.
class DirectorWorld {
	readonly director: DiscoveryDirector;
	readonly input: DirectorInput;
	private readonly _config: ExperienceConfig;
	private readonly _ground = flatGround();
	private readonly _movement = { isMoving: true, state: MovementState.Moving };
	private readonly _rig: DirectorInput["rig"] = {
		position: vec3(0, cameraHeight, 0),
		forward: vec3(0, 0, 1),
		project: (x, y, z, viewport, out) => {
			const { position } = this._rig;
			const halfHeight = tanHalfFov(viewport) * (z - position.z);
			out.x = (position.x - x) / (halfHeight * viewport.aspect);
			out.y = (y - position.y) / halfHeight;
			return halfHeight > 0;
		},
	};

	constructor(config: ExperienceConfig, anchors: DiscoveryAnchor[], seed = 1, fixed: FixedPlacement | null = null) {
		this._config = config;
		const types = new Set([DiscoveryType.Wombat, fixed?.type ?? DiscoveryType.Wombat]);
		this.director = new DiscoveryDirector(seed, [...types], fixed);
		const spark = vec3(0, sparkHeight, sparkAhead);
		this.input = {
			time: 0,
			pauseBegan: false,
			travelled: 0,
			investigating: false,
			movement: this._movement,
			forest: forestOf(anchors),
			rig: this._rig,
			track: { clearOfTrack: () => true },
			spark,
			restingSpark: vec3(spark.x, spark.y, spark.z),
			restingView: vec3(),
			torch: this.settled(MovementState.Moving, spark, 0),
			restingHeading: 0,
			ground: this._ground,
			guided: true,
			viewport: { aspect: 16 / 9, fov: config.travel.fov },
			eyesAhead: () => [],
		};
	}

	get active(): Readonly<ActiveDiscovery> | null {
		return this.director.active;
	}

	// Travels along +z at a steady speed, with the beam on the given heading.
	travel(seconds: number, speed = travelSpeed, heading = 0): void {
		this._movement.isMoving = true;
		this._movement.state = MovementState.Moving;
		runFrames(seconds, () => {
			this.jump(speed * frame);
			this.input.travelled += speed * frame;
			this.input.restingHeading = heading;
			this.shine(MovementState.Moving);
			this.step(false);
		});
	}

	// Comes to rest in the given state, with the spark settling `coast` metres further on and the beam turned to the
	// heading. Until `shine` changes it, the torch stays where the spark is, in the shape of the given state, which is
	// its moving shape unless said otherwise.
	stop(state: MovementState, heading = 0, coast = 0, torch = MovementState.Moving): void {
		const began = this._movement.isMoving;
		this._movement.isMoving = false;
		this._movement.state = state;
		this.input.restingSpark.z = this.input.spark.z + coast;
		this.input.restingHeading = heading;
		this.input.torch = this.settled(torch, this.input.spark, heading);
		this.step(began);
	}

	hold(seconds: number): void {
		runFrames(seconds, () => this.step(false));
	}

	// Moves the camera and spark along +z without a frame passing.
	jump(metres: number): void {
		this._rig.position.z += metres;
		this.input.spark.z += metres;
		this.input.restingSpark.z += metres;
	}

	// Sets the torch to the one settled in the given state at the spark's resting point.
	shine(state: MovementState, heading = this.input.restingHeading): void {
		this.input.torch = this.settled(state, this.input.restingSpark, heading);
	}

	private settled(state: MovementState, at: DirectorInput["spark"], heading: number): DirectorInput["torch"] {
		const torch = SparkLight.settle(state, at, heading, this._ground, this._config, settledTorch());
		return { ...torch, beamAngle: this._config.light.beamAngle[state] };
	}

	private step(pauseBegan: boolean): void {
		this.input.time += frame;
		this.input.pauseBegan = pauseBegan;
		this.director.update(this.input, frame, this._config);
	}
}

// The wombat is the only species in most of these worlds, so its cooldown would keep it from following itself.
const noCooldown = { types: { [DiscoveryType.Wombat]: { cooldown: 0 } } };
const cueAndPauseConfig = withConfig({
	discoveries: { ...noCooldown, revealProbability: 1, cueProbability: 1, minimumInterval: 0 },
});

function cueWorld(config = cueingConfig, anchors: DiscoveryAnchor[] = [], x = 0): DirectorWorld {
	const world = new DirectorWorld(config, [groundAnchor(x, sparkAhead + cueAhead), ...anchors]);
	world.travel(0.2);
	return world;
}

function revealedPauseDiscovery(): { world: DirectorWorld; discovery: Readonly<ActiveDiscovery> } {
	const world = new DirectorWorld(eagerConfig, nearAnchors());
	world.stop(MovementState.ShortPause);
	const discovery = world.active;
	if (!discovery)
		throw new Error("Expected a pause discovery.");
	world.shine(MovementState.LongPause);
	world.hold(frame);
	return { world, discovery };
}

describe("DiscoveryDirector transitions", () => {
	it.each([
		{ ahead: 10, placed: false },
		{ ahead: cueAhead, placed: true },
		{ ahead: 35, placed: false },
	])("places a cue $ahead m ahead of the spark only when that is within the cue band ($placed)", ({ ahead, placed }) => {
		const world = new DirectorWorld(cueingConfig, [groundAnchor(0, sparkAhead + ahead)]);

		world.travel(0.2);

		expect(world.active?.origin ?? null).toBe(placed ? DiscoveryOrigin.Travel : null);
		expect(world.active?.phase ?? null).toBe(placed ? DiscoveryPhase.Unnoticed : null);
	});

	it.each([
		{ action: "the traveller stops", stops: true, investigating: false, noticed: true },
		{ action: "the visitor points at it", stops: false, investigating: true, noticed: true },
		{ action: "the traveller carries on", stops: false, investigating: false, noticed: false },
	])("notices a cue when $action ($noticed)", ({ stops, investigating, noticed }) => {
		const world = cueWorld();
		const cue = world.active;

		world.input.investigating = investigating;
		if (stops)
			world.stop(MovementState.ShortPause, awayHeading);
		else
			world.travel(frame);

		expect(cue).not.toBeNull();
		expect(cue?.phase !== DiscoveryPhase.Unnoticed).toBe(noticed);
	});

	it.each([
		{ noticed: true, heading: 0, phase: DiscoveryPhase.Revealed },
		{ noticed: false, heading: 0, phase: DiscoveryPhase.Unnoticed },
		{ noticed: true, heading: awayHeading, phase: DiscoveryPhase.Noticed },
	])("reveals a cue only once it is noticed and the torch lights all of it (noticed $noticed, heading $heading)", ({
		noticed,
		heading,
		phase,
	}) => {
		const world = cueWorld();
		const cue = world.active;
		world.jump(cueAhead - 6);

		world.input.investigating = noticed;
		world.shine(MovementState.LongPause, heading);
		world.hold(frame);

		expect(cue?.phase).toBe(phase);
		expect(world.director.found).toBe(phase === DiscoveryPhase.Revealed ? 1 : 0);
	});

	it("reports a revealed discovery's type once", () => {
		const { world } = revealedPauseDiscovery();

		const first = world.director.consumeReveal();
		const second = world.director.consumeReveal();

		expect(first).toBe(DiscoveryType.Wombat);
		expect(second).toBeNull();
	});

	it("keeps a noticed cue that is not yet revealed while the traveller carries on past it", () => {
		// Beside the trail and on the far side from the beam, so neither the glow nor the beam lights it on the way past.
		const world = cueWorld(cueingConfig, [], -3);
		const cue = world.active;
		world.input.investigating = true;
		world.travel(frame, travelSpeed, awayHeading);
		world.input.investigating = false;
		let departed = false;
		let removedAt = Number.NaN;

		runFrames(6, () => {
			world.travel(frame, travelSpeed, awayHeading);
			departed ||= cue !== null && isDeparting(cue);
			removedAt = world.input.rig.position.z;
		}, () => world.active !== cue);

		expect(cue?.phase).toBe(DiscoveryPhase.Noticed);
		expect(world.active).not.toBe(cue);
		expect(departed).toBe(false);
		expect(removedAt).toBeGreaterThan(cue?.z ?? Number.POSITIVE_INFINITY);
	});

	it.each([
		{ where: "behind the camera", jump: cueAhead + 5 },
		{ where: "beyond the eyeshine range", jump: -25 },
	])("removes a cue that is not yet revealed once it is $where", ({ jump }) => {
		const world = cueWorld();
		const cue = world.active;
		world.travel(frame);
		const keptBefore = world.active === cue;

		world.jump(jump);
		world.travel(frame);

		expect(keptBefore).toBe(true);
		expect(world.active).not.toBe(cue);
		expect(cue?.phase).toBe(DiscoveryPhase.Unnoticed);
	});

	it.each([
		{ travel: [eagerConfig.discoveries.departGrace - 0.1], phase: DiscoveryPhase.Revealed },
		{ travel: [eagerConfig.discoveries.departGrace + 0.1], phase: DiscoveryPhase.Leaving },
		{ travel: [1, 1], phase: DiscoveryPhase.Revealed },
	])("starts a revealed discovery leaving only after the departure grace of continuous travel ($travel s)", ({
		travel,
		phase,
	}) => {
		const { world, discovery } = revealedPauseDiscovery();

		for (const seconds of travel) {
			world.travel(seconds);
			world.stop(MovementState.ShortPause);
		}

		expect(discovery.phase).toBe(phase);
	});

	function leavingRevealedCue(): { world: DirectorWorld; cue: Readonly<ActiveDiscovery> | null; leaving: boolean } {
		const world = cueWorld();
		const cue = world.active;
		world.jump(cueAhead - 6);
		world.input.investigating = true;
		world.shine(MovementState.LongPause);
		world.hold(frame);
		world.input.investigating = false;
		world.travel(cueingConfig.discoveries.departGrace + 0.1, 1);
		return { world, cue, leaving: cue?.phase === DiscoveryPhase.Leaving };
	}

	it("lets a revealed cue that began leaving stay when the visitor carries on towards it and stops while it is lit", () => {
		const { world, cue, leaving } = leavingRevealedCue();

		world.stop(MovementState.ShortPause, 0, 0, MovementState.LongPause);

		expect(leaving).toBe(true);
		expect(world.active).toBe(cue);
		expect(cue?.phase).toBe(DiscoveryPhase.Revealed);
	});

	it("lets a pause discovery the visitor moves on from before it is revealed leave unrevealed, and stay leaving when they stop", () => {
		const world = new DirectorWorld(eagerConfig, nearAnchors());
		world.stop(MovementState.ShortPause);
		const discovery = world.active;
		world.travel(eagerConfig.discoveries.departGrace + 0.1, 0);
		const phaseAfterTravel = discovery?.phase;

		world.stop(MovementState.ShortPause, 0, 0, MovementState.LongPause);

		expect(phaseAfterTravel).toBe(DiscoveryPhase.LeavingUnrevealed);
		expect(discovery?.phase).toBe(DiscoveryPhase.LeavingUnrevealed);
		expect(world.director.found).toBe(0);
	});

	it("starts a recovered discovery leaving again only after another departure grace of travel", () => {
		const { world, cue } = leavingRevealedCue();
		world.stop(MovementState.ShortPause, 0, 0, MovementState.LongPause);

		world.travel(cueingConfig.discoveries.departGrace - 0.1, 0);
		const earlyPhase = cue?.phase;
		world.travel(0.2, 0);

		expect(earlyPhase).toBe(DiscoveryPhase.Revealed);
		expect(cue?.phase).toBe(DiscoveryPhase.Leaving);
	});

	it("keeps a leaving discovery leaving when the visitor stops where the torch no longer lights it", () => {
		const { world, cue } = leavingRevealedCue();
		world.jump(-cueingConfig.discoveries.departDistance);

		world.stop(MovementState.ShortPause, Math.PI, 0, MovementState.LongPause);

		expect(cue?.phase).toBe(DiscoveryPhase.Leaving);
		expect(world.active).toBe(cue);
	});

	it.each([
		{ torch: "lights it", heading: 0, removed: false },
		{ torch: "is turned away", heading: Math.PI, removed: true },
	])("removes a leaving discovery once it is out of reach only if the torch no longer reaches it ($torch)", ({
		heading,
		removed,
	}) => {
		const { world, discovery } = revealedPauseDiscovery();
		world.travel(eagerConfig.discoveries.departGrace + 0.1, 0);
		world.jump(-20);

		world.input.restingHeading = Math.atan2(discovery.x - world.input.spark.x, discovery.z - world.input.spark.z) + heading;
		world.shine(MovementState.Moving);
		world.hold(frame);

		expect(discovery.phase).toBe(DiscoveryPhase.Leaving);
		expect(world.active === null).toBe(removed);
	});

	it.each([
		{ when: "every pause should reveal one", config: eagerConfig, guided: true, state: MovementState.ShortPause, placed: true },
		{
			when: "the roll fails",
			config: withConfig({ discoveries: { revealProbability: 0 } }, eagerConfig),
			guided: true,
			state: MovementState.ShortPause,
			placed: false,
		},
		{ when: "the pointer has not moved yet", config: eagerConfig, guided: false, state: MovementState.ShortPause, placed: false },
		{ when: "the beam has finished widening", config: eagerConfig, guided: true, state: MovementState.LongPause, placed: false },
	])("rolls for a pause discovery when a pause begins: $when ($placed)", ({ config, guided, state, placed }) => {
		const world = new DirectorWorld(config, nearAnchors());
		world.input.guided = guided;

		world.stop(state, 0, 0, state);
		world.hold(1);

		expect(world.active?.origin ?? null).toBe(placed ? DiscoveryOrigin.Pause : null);
		expect(world.active?.phase ?? null).toBe(placed ? DiscoveryPhase.Hidden : null);
	});

	it.each([
		{ torch: MovementState.Moving, phase: DiscoveryPhase.Revealed },
		{ torch: MovementState.LongPause, phase: DiscoveryPhase.Noticed },
	])("reveals a distant cue the visitor points at only within the reach of the beam's current shape ($torch)", ({
		torch,
		phase,
	}) => {
		const world = cueWorld();
		const cue = world.active;

		world.input.investigating = true;
		world.shine(torch, 0);
		world.hold(frame);

		expect(cue?.phase).toBe(phase);
	});

	// `restShort` is how far short of the cue the spark comes to rest, or null when it rests where it is, 18 m short.
	it.each([
		{ when: "every settled torch will light it", heading: 0, restShort: 7, investigating: false, leaves: false },
		{ when: "only the short-pause torch will light it", heading: 0, restShort: 14.5, investigating: false, leaves: false },
		{ when: "the settled beam is turned away from it", heading: awayHeading, restShort: null, investigating: false, leaves: true },
		{ when: "it is beyond every settled beam's reach", heading: 0, restShort: null, investigating: false, leaves: true },
		{ when: "the visitor is pointing at it", heading: 0, restShort: null, investigating: true, leaves: false },
	])("decides as a pause begins whether a noticed cue stays to be revealed: $when (leaves $leaves)", ({
		heading,
		restShort,
		investigating,
		leaves,
	}) => {
		const world = cueWorld(cueAndPauseConfig, nearAnchors());
		const cue = world.active;
		const coast = restShort === null || !cue ? 0 : cue.z - restShort - world.input.spark.z;

		world.input.investigating = investigating;
		world.stop(MovementState.ShortPause, heading, coast, MovementState.ShortPause);

		expect(cue?.phase).toBe(leaves ? DiscoveryPhase.Fading : DiscoveryPhase.Noticed);
	});

	it("keeps the slot for a cue the settled torch will light, and reveals it once the beam has widened", () => {
		const world = cueWorld(cueAndPauseConfig, nearAnchors());
		const cue = world.active;
		world.stop(MovementState.ShortPause, 0, cueAhead - 8, MovementState.ShortPause);
		world.hold(1);
		const keptSlot = cue !== null && world.active === cue && cue.phase === DiscoveryPhase.Noticed;

		world.shine(MovementState.LongPause);
		world.hold(frame);

		expect(keptSlot).toBe(true);
		expect(cue?.phase).toBe(DiscoveryPhase.Revealed);
	});

	const spaced = (cueProbability: number): ExperienceConfig =>
		withConfig({ discoveries: { ...noCooldown, revealProbability: 1, cueProbability, minimumInterval: 2.5 } });

	function afterPauseDiscoveryHasGone(): DirectorWorld {
		const world = new DirectorWorld(spaced(0), nearAnchors());
		world.stop(MovementState.ShortPause);
		world.shine(MovementState.LongPause);
		world.hold(frame);
		world.travel(eagerConfig.discoveries.departGrace + 0.1, 0);
		world.jump(-50);
		world.travel(frame, 0);
		world.jump(50);
		return world;
	}

	// The cue row waits for the released cue to fade before anything can be placed.
	it.each([
		{ last: "a pause discovery that has gone", arrange: afterPauseDiscoveryHasGone, wait: 0.5, placed: false },
		{ last: "a cue that left unrevealed", arrange: () => cueWorld(spaced(1), nearAnchors()), wait: 1.5, placed: true },
	])("waits the minimum interval after the last discovery before a pause places another: $last ($placed)", ({
		arrange,
		wait,
		placed,
	}) => {
		const world = arrange();
		const slotFree = world.active === null || world.active.origin === DiscoveryOrigin.Travel;

		world.stop(MovementState.ShortPause, awayHeading);
		world.hold(wait);

		expect(slotFree).toBe(true);
		expect(world.input.time).toBeLessThan(2.5);
		expect(world.active?.origin === DiscoveryOrigin.Pause).toBe(placed);
	});

	function pausedIn(state: MovementState, anchors: DiscoveryAnchor[]): DirectorWorld {
		const world = new DirectorWorld(eagerConfig, anchors);
		world.stop(state);
		return world;
	}

	function pausedBesideLeavingCue(): DirectorWorld {
		const world = cueWorld(withConfig({ discoveries: { cueFadeTime: 5 } }, cueAndPauseConfig), nearAnchors());
		world.stop(MovementState.ShortPause, awayHeading);
		return world;
	}

	function widen(world: DirectorWorld): void {
		world.shine(MovementState.LongPause);
		world.hold(frame);
	}

	function moveOn(world: DirectorWorld): void {
		world.travel(frame);
	}

	it.each([
		{ ends: "travel resumes", arrange: () => pausedIn(MovementState.ShortPause, []), end: moveOn, failures: 1 },
		{ ends: "the beam finishes widening", arrange: () => pausedIn(MovementState.LongPause, []), end: widen, failures: 1 },
		{ ends: "a discovery is placed", arrange: () => pausedIn(MovementState.ShortPause, nearAnchors()), end: moveOn, failures: 0 },
		{ ends: "travel resumes while a leaving cue holds the slot", arrange: pausedBesideLeavingCue, end: moveOn, failures: 0 },
	])("counts a pause roll that ends with nothing placed as a failure only if it looked for a spot: $ends ($failures)", ({
		arrange,
		end,
		failures,
	}) => {
		const world = arrange();
		world.hold(0.5);
		const whilePending = world.director.placementFailures[DiscoveryOrigin.Pause];

		end(world);

		expect(whilePending).toBe(0);
		expect(world.director.placementFailures[DiscoveryOrigin.Pause]).toBe(failures);
		expect(world.director.placementFailures[DiscoveryOrigin.Travel]).toBe(0);
	});

	it("counts each cue roll that finds no spot as a failure", () => {
		const world = new DirectorWorld(cueingConfig, []);

		world.travel(1);

		expect(world.director.placementFailures[DiscoveryOrigin.Travel]).toBeGreaterThan(0);
		expect(world.director.placementFailures[DiscoveryOrigin.Pause]).toBe(0);
	});

	it("rolls for cues per metre travelled, not per second", () => {
		const metres = 60;
		// With no anchors every roll fails, so the failures count the rolls and no cue ever holds the slot.
		const rollsPerMetre = (speed: number): number => {
			const world = new DirectorWorld(cueingConfig, []);
			world.travel(metres / speed, speed);
			return world.director.placementFailures[DiscoveryOrigin.Travel] / world.input.travelled;
		};

		const fast = rollsPerMetre(travelSpeed);
		const slow = rollsPerMetre(travelSpeed / 3);

		expect(fast).toBeGreaterThan(0);
		expect(slow).toBeCloseTo(fast, 1);
	});

	it("lets a cue that stopping cannot reveal leave, so the pause places a discovery of its own", () => {
		const world = cueWorld(cueAndPauseConfig, nearAnchors());
		const cue = world.active;

		world.stop(MovementState.ShortPause, awayHeading);
		world.hold(cueAndPauseConfig.discoveries.cueFadeTime + 0.5);

		expect(cue?.phase).toBe(DiscoveryPhase.Fading);
		expect(world.active?.origin).toBe(DiscoveryOrigin.Pause);
	});

	it.each([{ fadeTime: 1 }, { fadeTime: 2 }])("fades a released cue's eyeshine out over cueFadeTime before removing it ($fadeTime s)", ({
		fadeTime,
	}) => {
		const world = cueWorld(withConfig({ discoveries: { cueFadeTime: fadeTime } }, cueAndPauseConfig), nearAnchors());
		const cue = world.active;
		world.stop(MovementState.ShortPause, awayHeading);

		world.hold(fadeTime / 2);
		const halfway = { kept: world.active === cue, eyeshineLeft: cue?.eyeshineLeft };
		world.hold(fadeTime / 2 + 0.1);

		expect(halfway.kept).toBe(true);
		expect(halfway.eyeshineLeft).toBeCloseTo(0.5, 1);
		expect(cue?.eyeshineLeft).toBe(0);
		expect(world.active).not.toBe(cue);
	});

	it("keeps a cue the moving beam still shows when the pause cannot reveal it, and lets it go once the beam shortens", () => {
		const world = new DirectorWorld(cueAndPauseConfig, [groundAnchor(0, sparkAhead + 26), ...nearAnchors()]);
		world.travel(0.2);
		const cue = world.active;
		const fadeTime = cueAndPauseConfig.discoveries.cueFadeTime;

		world.stop(MovementState.ShortPause);
		world.hold(fadeTime + 0.5);
		const keptWhileShown = world.active === cue && cue?.phase === DiscoveryPhase.Noticed;
		world.shine(MovementState.ShortPause);
		world.hold(fadeTime + 0.5);

		expect(cue?.origin).toBe(DiscoveryOrigin.Travel);
		expect(keptWhileShown).toBe(true);
		expect(cue?.phase).toBe(DiscoveryPhase.Fading);
		expect(world.active?.origin).toBe(DiscoveryOrigin.Pause);
	});

	it("keeps a released cue the torch comes to show until the dark closes over it again", () => {
		const world = cueWorld(cueAndPauseConfig);
		const cue = world.active;
		const fadeTime = cueAndPauseConfig.discoveries.cueFadeTime;
		world.stop(MovementState.ShortPause, awayHeading);
		const released = cue?.phase === DiscoveryPhase.Fading;

		world.shine(MovementState.Moving, 0);
		world.hold(fadeTime + 0.5);
		const keptWhileShown = world.active === cue;
		world.shine(MovementState.Moving, awayHeading);
		world.hold(frame);

		expect(released).toBe(true);
		expect(keptWhileShown).toBe(true);
		expect(world.active).toBeNull();
	});

	it("lets a cue go when the visitor stops pointing at it during a pause that cannot reveal it", () => {
		const world = cueWorld(cueAndPauseConfig, nearAnchors());
		const cue = world.active;
		world.input.investigating = true;
		world.stop(MovementState.ShortPause, 0, 0, MovementState.ShortPause);
		world.hold(0.5);
		const keptWhilePointing = world.active === cue && cue?.phase === DiscoveryPhase.Noticed;

		world.input.investigating = false;
		world.input.restingHeading = awayHeading;
		world.shine(MovementState.Moving);
		world.hold(cueAndPauseConfig.discoveries.cueFadeTime + 0.5);

		expect(keptWhilePointing).toBe(true);
		expect(cue?.phase).toBe(DiscoveryPhase.Fading);
		expect(world.active?.origin).toBe(DiscoveryOrigin.Pause);
	});
});

describe("DiscoveryDirector in the simulation", () => {
	it("places a discovery when a pause begins and reveals it as the light grows", () => {
		const simulation = new Simulation(21, () => eagerConfig);

		travelThenPause(simulation, 4, 1.2);
		const placed = simulation.discoveries.active;
		const earlyPhase = placed?.phase;
		runUntil(simulation, 8, () => placed?.phase === DiscoveryPhase.Revealed);

		expect(placed).not.toBeNull();
		expect(earlyPhase).toBe(DiscoveryPhase.Hidden);
		expect(placed?.phase).toBe(DiscoveryPhase.Revealed);
	});

	it("lets a discovery depart once the traveller moves on", () => {
		const simulation = new Simulation(21, () => eagerConfig);
		travelThenPause(simulation, 4, 4);
		const first = simulation.discoveries.active;

		travelThenPause(simulation, 4, 0);
		runUntil(simulation, 10, () => simulation.discoveries.active?.id !== first?.id, () => steerOnTrack(simulation));

		expect(first).not.toBeNull();
		expect(simulation.discoveries.active?.id).not.toBe(first?.id);
	});

	it("never shows the same type twice in a row", { timeout: slowTestTimeout }, () => {
		const simulation = new Simulation(5, () => eagerConfig);
		const seen: DiscoveryType[] = [];
		let lastId = 0;

		for (let round = 0; round < 8; round++) {
			travelThenPause(simulation, 4, 4);
			const active = simulation.discoveries.active;
			if (active && active.id !== lastId) {
				seen.push(active.type);
				lastId = active.id;
			}
			holdOnTrack(simulation, 400 * frame);
		}

		for (let i = 1; i < seen.length; i++)
			expect(seen[i]).not.toBe(seen[i - 1]);
		expect(seen.length).toBeGreaterThan(1);
	});

	it("reports each revealed discovery's type once", () => {
		const { found, reports } = firstSeedThat((seed) => {
			const simulation = new Simulation(seed, () => eagerConfig, { discoveryTypes: [DiscoveryType.Koala] });
			const collected: DiscoveryType[] = [];
			const collectReports = (): void => {
				const revealed = simulation.discoveries.consumeReveal();
				if (revealed)
					collected.push(revealed);
			};
			holdOnTrack(simulation, 4, collectReports);
			pointAway(simulation, 6, collectReports);
			return simulation.discoveries.found > 0 ? { found: simulation.discoveries.found, reports: collected } : null;
		});

		expect(reports).toEqual(Array.from({ length: found }, () => DiscoveryType.Koala));
	});

	it("stops choosing a type once it is made unavailable", () => {
		const simulation = new Simulation(21, () => eagerConfig, { discoveryTypes: [DiscoveryType.Music] });

		simulation.discoveries.setAvailable(DiscoveryType.Music, false);
		travelThenPause(simulation, 4, 6);

		expect(simulation.discoveries.active).toBeNull();
		expect(simulation.discoveries.found).toBe(0);
	});

	it("waits to place a type until its models have loaded", () => {
		const simulation = new Simulation(21, () => eagerConfig, { discoveryTypes: [DiscoveryType.Koala] });
		simulation.discoveries.setLoaded(DiscoveryType.Koala, false);
		travelThenPause(simulation, 4, 1.2);
		const whileLoading = simulation.discoveries.active;

		simulation.discoveries.setLoaded(DiscoveryType.Koala, true);
		travelThenPause(simulation, 4, 1.2);

		expect(whileLoading).toBeNull();
		expect(simulation.discoveries.active?.type).toBe(DiscoveryType.Koala);
	});

	it("keeps a type unavailable when its models load after it was made unavailable", () => {
		const simulation = new Simulation(21, () => eagerConfig, { discoveryTypes: [DiscoveryType.Music] });

		simulation.discoveries.setAvailable(DiscoveryType.Music, false);
		simulation.discoveries.setLoaded(DiscoveryType.Music, true);
		travelThenPause(simulation, 4, 6);

		expect(simulation.discoveries.active).toBeNull();
	});

	it("still places a discovery when one slow frame skips past the short pause", { timeout: slowTestTimeout }, () => {
		const slowFrame = eagerConfig.movement.mediumPause + 0.1;
		let skipped = 0;
		let placed = 0;

		for (let seed = 1; seed <= 10; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig, { maxFrameDelta: slowFrame });
			travelThenPause(simulation, 4, 0);
			simulation.tick(slowFrame);
			if (simulation.movement.previousState === MovementState.Moving && simulation.movement.state === MovementState.MediumPause)
				skipped++;
			runSimulation(simulation, 2);
			if (simulation.discoveries.active)
				placed++;
		}

		expect(skipped).toBe(10);
		expect(placed).toBeGreaterThanOrEqual(8);
	});

	it("reliably finds somewhere to place a discovery when every pause should reveal one", { timeout: slowTestTimeout }, () => {
		let revealed = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig);
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 10, () => simulation.discoveries.found > 0);
			if (simulation.discoveries.found > 0)
				revealed++;
		}

		expect(revealed).toBeGreaterThanOrEqual(18);
	});

	it("still places pause discoveries when the beam does not widen on pausing", { timeout: slowTestTimeout }, () => {
		const unwidened = withConfig({ light: { beamAngle: { shortPause: 30, mediumPause: 30, longPause: 30 } } }, eagerConfig);
		let placed = 0;

		for (let seed = 1; seed <= 10; seed++) {
			const simulation = new Simulation(seed, () => unwidened);
			travelThenPause(simulation, 4, 6);
			if (simulation.discoveries.active)
				placed++;
		}

		expect(placed).toBeGreaterThanOrEqual(3);
	});

	it("places a pause discovery in the dark and reveals it once the widened beam lights it as brightly as puts its eyes out", { timeout: slowTestTimeout }, () => {
		const putOut = eagerConfig.light.eyeshineBrightness;
		const brightnessOn = (simulation: Simulation, active: Readonly<ActiveDiscovery>): number =>
			torchBrightness(simulation.light, active.x, active.y + bodyCentre * active.scale, active.z, lightSample());
		let placed = 0;
		let revealed = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig);
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 2, () => simulation.discoveries.active !== null);
			const active = simulation.discoveries.active;
			if (!active || discoveryDefinitions[active.type].selfLit)
				continue;

			placed++;
			expect(brightnessOn(simulation, active)).toBeLessThan(putOut / 3);
			runUntil(simulation, 8, () => isRevealed(active));
			if (isRevealed(active)) {
				revealed++;
				expect(brightnessOn(simulation, active)).toBeGreaterThanOrEqual(putOut);
			}
		}

		expect(placed).toBeGreaterThanOrEqual(14);
		expect(revealed).toBeGreaterThanOrEqual(placed - 1);
	});

	it("counts the garden orb-weaver found only once a brighter light stays on it, which still comes from waiting", { timeout: slowTestTimeout }, () => {
		const type = DiscoveryType.GardenOrbWeaver;
		const config = withConfig({ discoveries: { minimumInterval: 0 } }, eagerConfig);
		const { findBrightness, findTime } = config.discoveries.types[type];
		const needed = config.light.eyeshineBrightness * findBrightness;
		const sample = lightSample();
		let placed = 0;
		let revealed = 0;

		for (let seed = 1; seed <= 24; seed++) {
			const simulation = new Simulation(seed, () => config, { discoveryTypes: [type] });
			simulation.discoveries.setBody(type, { bottom: -0.05, top: 0.05, side: 0.03 });
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 2, () => simulation.discoveries.active !== null);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			const { x, y, z, scale, body } = active;
			const onBody = (): number => torchOnWholeBody(simulation.light, x, y, z, scale, body, sample);
			let litFor = 0;
			runUntil(simulation, 14, () => {
				litFor = onBody() >= needed ? litFor + frame : 0;
				return isRevealed(active);
			});
			if (isRevealed(active)) {
				revealed++;
				expect(litFor).toBeGreaterThanOrEqual(findTime - frame);
			}
		}

		expect(needed).toBeGreaterThan(config.light.eyeshineBrightness);
		expect(findTime).toBeGreaterThan(0);
		expect(placed).toBeGreaterThanOrEqual(3);
		expect(revealed).toBeGreaterThanOrEqual(placed - 1);
	});

	it("puts out a measured body's eyes once any part is lit, and counts it found only once all of it is lit", { timeout: slowTestTimeout }, () => {
		const kangaroo = { bottom: 0, top: 1.5, side: 0.35 };
		const putOut = eagerConfig.light.eyeshineBrightness;
		const sample = lightSample();
		let revealed = 0;
		let seenBeforeFound = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig, { discoveryTypes: [DiscoveryType.Kangaroo] });
			simulation.discoveries.setBody(DiscoveryType.Kangaroo, kangaroo);
			const lit = (active: Readonly<ActiveDiscovery>, measure: typeof torchOnBody): number =>
				measure(simulation.light, active.x, active.y, active.z, active.scale, active.body, sample);
			travelThenPause(simulation, 4, 0);
			let active: Readonly<ActiveDiscovery> | null = null;
			let dimmestBefore = 0;
			let eyesOut = false;
			const found = (): boolean => {
				if (!active)
					return false;

				eyesOut ||= lit(active, torchOnBody) >= putOut;
				if (!isRevealed(active))
					return false;

				revealed++;
				if (dimmestBefore < putOut)
					seenBeforeFound += eyesOut ? 1 : 0;
				expect(eyesOut).toBe(true);
				expect(lit(active, torchOnWholeBody)).toBeGreaterThanOrEqual(putOut);
				return true;
			};
			runUntil(simulation, 10, found, () => {
				active = simulation.discoveries.active;
				dimmestBefore = active ? lit(active, torchOnWholeBody) : 0;
			});
		}

		expect(revealed).toBeGreaterThanOrEqual(8);
		expect(seenBeforeFound).toBe(revealed);
	});

	it("reveals an animal 3 m up a tree only once the torch lights its body brightly, not the ground beneath it", () => {
		const high = withConfig({ discoveries: { trunkAnchorHeight: 3 } }, eagerConfig);
		const putOut = high.light.eyeshineBrightness;
		const sample = lightSample();

		const { revealedInDark, litBeneath } = firstSeedThat((seed) => {
			const simulation = new Simulation(seed, () => high, { discoveryTypes: [DiscoveryType.Koala] });
			let beneath = false;
			let outcome = null as { revealedInDark: boolean; litBeneath: boolean } | null;
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 16, () => {
				const active = simulation.discoveries.active;
				if (!active)
					return false;

				const onBody = torchBrightness(simulation.light, active.x, active.y + bodyCentre * active.scale, active.z, sample);
				const groundY = simulation.ground.heightAt(active.x, active.z);
				if (isRevealed(active))
					outcome = { revealedInDark: onBody < putOut, litBeneath: beneath };
				else if (torchBrightness(simulation.light, active.x, groundY, active.z, sample) >= putOut)
					beneath = true;
				return outcome !== null;
			});
			return outcome;
		});

		expect(revealedInDark).toBe(false);
		expect(litBeneath).toBe(true);
	});

	it("places branch animals in a fair share of pauses when only tree animals are enabled", { timeout: slowTestTimeout }, () => {
		const onBranches = new Set(typesOn(AnchorKind.Branch));
		let placed = 0;
		let branch = 0;

		for (let seed = 1; seed <= 30; seed++) {
			const simulation = new Simulation(seed, () => eagerConfig, { discoveryTypes: treeAnimals });
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 3, () => simulation.discoveries.active !== null);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			if (onBranches.has(active.type))
				branch++;
		}

		expect(placed).toBeGreaterThanOrEqual(20);
		expect(branch / placed).toBeGreaterThan(0.3);
	});

	it("waits for the traveller to move before revealing anything", () => {
		const simulation = new Simulation(2, () => eagerConfig);

		runSimulation(simulation, 4);

		expect(simulation.movement.state).toBe(MovementState.LongPause);
		expect(simulation.discoveries.active).toBeNull();
	});
});

describe("DiscoveryDirector travel cues", () => {
	// The near-track attention rule would stop travel for a cue that happens to sit on the trail under the pointer.
	const ignoring = withConfig({ movement: { investigateRadius: 0 } }, cueingConfig);

	function travelUntilCue(simulation: Simulation, seconds: number): void {
		runUntil(simulation, seconds, () => simulation.discoveries.active !== null, () => steerOnTrack(simulation));
	}

	function pointAt(simulation: Simulation, cue: Readonly<ActiveDiscovery>, seconds: number): void {
		const screen = { x: 0, y: 0 };
		runUntil(simulation, seconds, () => isRevealed(cue), () => {
			if (simulation.rig.project(cue.x, cue.y + bodyCentre * cue.scale, cue.z, simulation.viewport, screen))
				simulation.pointer.setPosition(screen.x, screen.y);
		});
	}

	it("places a cue ahead, beyond the glow and within the eyeshine range, during travel", () => {
		const simulation = new Simulation(21, () => cueingConfig);

		travelUntilCue(simulation, 4);
		const cue = simulation.discoveries.active;
		const distance = cue ? distanceToBody(cue, cue.scale, simulation.spark.position) : 0;

		expect(cue?.origin).toBe(DiscoveryOrigin.Travel);
		expect(cue?.phase).toBe(DiscoveryPhase.Unnoticed);
		expect(simulation.movement.isMoving).toBe(true);
		expect(distance).toBeGreaterThan(simulation.light.shape.glowRadius);
		expect(distance).toBeLessThan(eyeshineDistance(cueingConfig.light));
	});

	it("keeps a cue beyond the glow while it is still shrinking after a pause", () => {
		const simulation = new Simulation(21, () => cueingConfig);
		pointAway(simulation, 4);
		let litAtPlacement: boolean | null = null;

		holdOnTrack(simulation, 4, () => {
			const cue = simulation.discoveries.active;
			if (cue && litAtPlacement === null)
				litAtPlacement = distanceToBody(cue, cue.scale, simulation.spark.position) <= simulation.light.shape.glowRadius;
		});

		expect(litAtPlacement).toBe(false);
	});

	it("places cues out along the torch's beam, where their eyes catch it", { timeout: slowTestTimeout }, () => {
		const { cueNearDistance, cueFarDistance } = cueingConfig.light;
		const distances: number[] = [];
		const glints: number[] = [];

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => cueingConfig);
			travelUntilCue(simulation, 6);
			const cue = simulation.discoveries.active;
			if (cue?.origin !== DiscoveryOrigin.Travel)
				continue;

			const distance = distanceToBody(cue, cue.scale, simulation.spark.position);
			distances.push(distance);
			glints.push(eyeshineFor(distance, eyeshineDistance(cueingConfig.light), cueingConfig.discoveries));
		}

		expect(distances.length).toBeGreaterThanOrEqual(18);
		expect(Math.min(...distances)).toBeGreaterThanOrEqual(cueNearDistance - 0.5);
		expect(Math.max(...distances)).toBeLessThanOrEqual(cueFarDistance + 0.5);
		expect(Math.min(...glints)).toBeGreaterThan(0.5);
	});

	it("reveals a distant cue the visitor points at once the beam lights all of its body", () => {
		const simulation = new Simulation(2, () => cueingConfig);
		simulation.setViewport(16 / 9, cueingConfig.travel.fov);
		travelUntilCue(simulation, 6);
		const cue = simulation.discoveries.active;
		if (!cue)
			throw new Error("Expected a travel cue.");

		pointAt(simulation, cue, 6);

		expect(isRevealed(cue)).toBe(true);
		expect(torchOnWholeBody(simulation.light, cue.x, cue.y, cue.z, cue.scale, cue.body, lightSample()))
			.toBeGreaterThanOrEqual(cueingConfig.light.eyeshineBrightness);
		expect(distanceToBody(cue, cue.scale, simulation.spark.position)).toBeGreaterThan(cueingConfig.light.glowRadius.longPause);
	});

	it("never takes away a revealed discovery while the torch still lights it", { timeout: slowTestTimeout }, () => {
		const sample = lightSample();
		let vanishedInLight = 0;
		let departed = 0;

		for (let seed = 1; seed <= 8; seed++) {
			const simulation = new Simulation(seed, () => cueingConfig);
			simulation.setViewport(16 / 9, cueingConfig.travel.fov);
			travelUntilCue(simulation, 6);
			const cue = simulation.discoveries.active;
			if (!cue)
				continue;
			pointAt(simulation, cue, 1);

			let litLastFrame = false;
			let inFrontLastFrame = false;
			runFrames(10, () => {
				holdOnTrack(simulation, frame);
				const rig = simulation.rig;
				litLastFrame = sampleLight(simulation.light.shape, cue.x, cue.y + bodyCentre * cue.scale, cue.z, sample).light > 0;
				inFrontLastFrame = (cue.x - rig.position.x) * rig.forward.x + (cue.z - rig.position.z) * rig.forward.z > 0;
			}, () => simulation.discoveries.active !== cue);
			if (simulation.discoveries.active !== cue) {
				departed++;
				if (litLastFrame && inFrontLastFrame)
					vanishedInLight++;
			}
		}

		expect(departed).toBeGreaterThan(0);
		expect(vanishedInLight).toBe(0);
	});

	it("reliably finds somewhere for a cue when every metre rolls for one", { timeout: slowTestTimeout }, () => {
		let cued = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => cueingConfig);
			travelUntilCue(simulation, 4);
			if (simulation.discoveries.active?.origin === DiscoveryOrigin.Travel)
				cued++;
		}

		expect(cued).toBeGreaterThanOrEqual(18);
	});

	it("never reveals a cue the traveller keeps travelling past", () => {
		const simulation = new Simulation(21, () => ignoring);
		let cues = 0;
		let lastId = 0;

		holdOnTrack(simulation, 20, () => {
			const active = simulation.discoveries.active;
			if (active && active.id !== lastId) {
				cues++;
				lastId = active.id;
			}
		});

		expect(cues).toBeGreaterThan(2);
		expect(simulation.discoveries.found).toBe(0);
	});

	it("lets an ignored cue leave once it is behind the camera or out of the eyeshine range", () => {
		const simulation = new Simulation(21, () => ignoring);
		travelUntilCue(simulation, 4);
		const cue = simulation.discoveries.active;
		const gone = { seen: false, behind: false, beyondEyeshine: false };

		runFrames(10, () => {
			holdOnTrack(simulation, frame);
			if (cue && simulation.discoveries.active?.id !== cue.id) {
				const rig = simulation.rig;
				gone.seen = true;
				gone.behind = (cue.x - rig.position.x) * rig.forward.x + (cue.z - rig.position.z) * rig.forward.z < 0;
				gone.beyondEyeshine = distanceToBody(cue, cue.scale, simulation.spark.position) > eyeshineDistance(ignoring.light);
			}
		}, () => gone.seen);

		expect(cue).not.toBeNull();
		expect(gone.behind || gone.beyondEyeshine).toBe(true);
		expect(cue?.phase).toBe(DiscoveryPhase.Unnoticed);
	});

	it("keeps a cue that was noticed but not yet revealed until the traveller passes it", () => {
		const simulation = new Simulation(21, () => ignoring);
		travelUntilCue(simulation, 4);
		// Marks the cue as noticed without the pause or pointing that would usually notice it.
		const cue = stageDiscovery(simulation.discoveries, { phase: DiscoveryPhase.Noticed });
		let departedUnrevealed = false;

		runFrames(10, () => {
			holdOnTrack(simulation, frame);
			if (isDeparting(cue) && !isRevealed(cue))
				departedUnrevealed = true;
		}, () => simulation.discoveries.active?.id !== cue.id);

		expect(simulation.discoveries.active?.id).not.toBe(cue.id);
		expect(departedUnrevealed).toBe(false);
	});

	it("either reveals a cue the traveller stops for or lets it leave, so it never holds the slot unrevealed", { timeout: slowTestTimeout }, () => {
		let revealed = 0;
		let left = 0;
		let waiting = 0;

		for (let seed = 1; seed <= 20; seed++) {
			const simulation = new Simulation(seed, () => cueingConfig);
			travelUntilCue(simulation, 6);
			const cue = simulation.discoveries.active;
			if (cue?.origin !== DiscoveryOrigin.Travel)
				continue;

			pointAway(simulation, 6);
			if (isRevealed(cue))
				revealed++;
			else if (isDeparting(cue))
				left++;
			else
				waiting++;
		}

		expect(revealed).toBeGreaterThan(0);
		expect(left).toBeGreaterThan(0);
		expect(waiting).toBe(0);
	});

	it("only shows discoveries with eyes or a light of their own as cues", () => {
		const simulation = new Simulation(21, () => cueingConfig, { discoveryTypes: [DiscoveryType.MountainBike, DiscoveryType.Tent] });

		holdOnTrack(simulation, 8);

		expect(simulation.discoveries.active).toBeNull();
	});
});

describe("DiscoveryDirector self-lit discoveries", () => {
	const dwell = eagerConfig.discoveries.selfLitDwell;
	const ahead = { x: 0, z: 20 };
	const offScreen = { x: 30, z: 2 };

	// A tent staged where the paused camera, looking along +z, does or does not see it.
	function stagedTent(at: { x: number; z: number }): DirectorWorld {
		const world = new DirectorWorld(eagerConfig, nearAnchors());
		world.stop(MovementState.LongPause);
		stageDiscovery(world.director, { type: DiscoveryType.Tent, phase: DiscoveryPhase.Hidden, ...at });
		return world;
	}

	it("counts a tent as found once it has stayed on screen for the dwell", () => {
		const world = stagedTent(ahead);

		world.hold(dwell * 0.8);
		const early = world.active?.phase;
		world.hold(dwell * 0.4);

		expect(early).toBe(DiscoveryPhase.Hidden);
		expect(world.active?.phase).toBe(DiscoveryPhase.Revealed);
	});

	it("never counts a tent that stays off the screen", () => {
		const world = stagedTent(offScreen);

		world.hold(dwell * 3);

		expect(world.active?.phase).toBe(DiscoveryPhase.Hidden);
		expect(world.director.found).toBe(0);
	});

	it("starts the dwell again when the tent leaves the screen", () => {
		const world = stagedTent(ahead);
		world.hold(dwell * 0.8);

		stageDiscovery(world.director, offScreen);
		world.hold(frame);
		stageDiscovery(world.director, ahead);
		world.hold(dwell * 0.8);

		expect(world.active?.phase).toBe(DiscoveryPhase.Hidden);
	});
});

describe("DiscoveryDirector bus shelter scenes", () => {
	const { findTime } = eagerConfig.discoveries.types[DiscoveryType.ShadowPassenger];
	const { followDelay } = eagerConfig.discoveries.shadow;
	const towardsSpark = Math.PI / 2;

	// A shelter 4 m ahead of the spark, in the paused torch's beam, with its opening turned by the given yaw.
	function stagedShelter(facing: number, type = DiscoveryType.ShadowPassenger): DirectorWorld {
		const world = new DirectorWorld(eagerConfig, nearAnchors());
		world.stop(MovementState.LongPause);
		world.shine(MovementState.LongPause);
		stageDiscovery(world.director, {
			type,
			phase: DiscoveryPhase.Hidden,
			x: 0,
			y: 0,
			z: sparkAhead + 4,
			facing,
			scale: 1,
			body: shelterBody,
			scene: waitingScene(),
		});
		return world;
	}

	it("starts the scene once the torch has lit the inside from in front, and finds it only when the scene plays", () => {
		const world = stagedShelter(towardsSpark);

		world.hold(findTime + frame * 2);
		const stirring = { phase: world.active?.phase, step: world.active?.scene?.step };
		world.hold(followDelay);

		expect(stirring).toEqual({ phase: DiscoveryPhase.Hidden, step: SceneStep.Stirring });
		expect(world.active?.phase).toBe(DiscoveryPhase.Revealed);
		expect(world.active?.scene?.step).toBe(SceneStep.Playing);
		expect(world.director.consumeReveal()).toBe(DiscoveryType.ShadowPassenger);
	});

	it("plans the burning airman's run across the trail ahead of the spark as its scene starts", () => {
		const world = stagedShelter(towardsSpark, DiscoveryType.BurningAirman);
		const trail = Array.from({ length: 41 }, (_, index) => ({ x: 0, y: 0, z: index, forwardX: 0, forwardZ: 1 }));
		world.input.eyesAhead = () => trail;
		const { crossAhead } = eagerConfig.discoveries.airman;

		world.hold(eagerConfig.discoveries.types[DiscoveryType.BurningAirman].findTime + frame * 2);
		const crossing = world.active?.scene?.route?.at(-2);

		expect(world.active?.scene?.step).toBe(SceneStep.Stirring);
		expect(crossing?.z).toBeGreaterThanOrEqual(world.input.spark.z + crossAhead);
	});

	it("keeps the burning airman's shelter waiting until there is a way for him to run", () => {
		const world = stagedShelter(towardsSpark, DiscoveryType.BurningAirman);
		const trail = Array.from({ length: 41 }, (_, index) => ({ x: 0, y: 0, z: index, forwardX: 0, forwardZ: 1 }));
		const airmanFind = eagerConfig.discoveries.types[DiscoveryType.BurningAirman].findTime;
		world.input.eyesAhead = () => [];

		world.hold(airmanFind * 3);
		const blocked = { phase: world.active?.phase, step: world.active?.scene?.step };
		world.input.eyesAhead = () => trail;
		world.hold(airmanFind + frame * 2);

		expect(blocked).toEqual({ phase: DiscoveryPhase.Hidden, step: SceneStep.Waiting });
		expect(world.active?.scene?.step).toBe(SceneStep.Stirring);
		expect(world.active?.scene?.route).toBeDefined();
	});

	describe("the Yowie", () => {
		const yowieFind = eagerConfig.discoveries.types[DiscoveryType.Yowie].findTime;
		const { waitTime, lungeTime, smotherTime, darkTime, wakeTime } = eagerConfig.discoveries.yowie;

		function lunging(): DirectorWorld {
			const world = stagedShelter(towardsSpark, DiscoveryType.Yowie);
			world.hold(yowieFind + frame * 2);
			world.hold(waitTime + frame * 2);
			return world;
		}

		it("lunges once it has sat in the light for waitTime, holding travel, without being found yet", () => {
			const world = lunging();

			expect(world.active?.phase).toBe(DiscoveryPhase.Vanishing);
			expect(world.director.holdsTravel).toBe(true);
			expect(world.director.consumeReveal()).toBeNull();
		});

		it("puts the light out as its hand closes and vanishes, with its shelter, once it is dark", () => {
			const world = lunging();

			world.hold(lungeTime + smotherTime + frame * 3);

			expect(world.active).toBeNull();
			expect(world.director.smother).toBe(1);
			expect(world.director.found).toBe(1);
			expect(world.director.consumeReveal()).toBeNull();
		});

		it("lets the visitor travel again as the light comes back, and announces the find once they have come round", () => {
			const world = lunging();
			world.hold(lungeTime + smotherTime + darkTime + frame * 4);

			const waking = { revealed: world.director.consumeReveal(), holding: world.director.holdsTravel };
			world.hold(wakeTime + frame * 2);

			expect(waking).toEqual({ revealed: null, holding: false });
			expect(world.director.consumeReveal()).toBe(DiscoveryType.Yowie);
			expect(world.director.smother).toBe(0);
			expect(world.director.faint.shown).toBe(false);
		});

		it("places nothing new while the light is out or coming back", () => {
			const world = lunging();
			world.hold(lungeTime + smotherTime + frame * 3);

			world.hold(darkTime + wakeTime * 0.9);

			expect(world.active).toBeNull();
		});

		it("settles back to wait, rather than lunging, when the visitor moves on while it stirs", () => {
			const world = stagedShelter(towardsSpark, DiscoveryType.Yowie);
			world.hold(yowieFind + frame * 2);

			world.travel(waitTime + frame * 2, 0.5);

			expect(world.active?.phase).not.toBe(DiscoveryPhase.Vanishing);
			expect(world.active?.scene?.step).toBe(SceneStep.Waiting);
			expect(world.director.holdsTravel).toBe(false);
		});
	});

	it("never starts the scene while the torch reaches the inside only through the back wall", () => {
		const world = stagedShelter(-towardsSpark);

		world.hold(findTime + followDelay + 2);

		expect(world.active?.phase).toBe(DiscoveryPhase.Hidden);
		expect(world.active?.scene?.step).toBe(SceneStep.Waiting);
	});

	it("starts the scene once the visitor stops in front of a shelter they walked up to before the torch found it", () => {
		const world = new DirectorWorld(eagerConfig, nearAnchors());
		world.stop(MovementState.LongPause);
		world.shine(MovementState.LongPause);
		stageDiscovery(world.director, {
			type: DiscoveryType.ShadowPassenger,
			phase: DiscoveryPhase.LeavingUnrevealed,
			x: 0,
			y: 0,
			z: sparkAhead + 4,
			facing: towardsSpark,
			scale: 1,
			body: shelterBody,
			scene: waitingScene(),
		});

		world.hold(findTime + followDelay + frame * 4);

		expect(world.active?.phase).toBe(DiscoveryPhase.Revealed);
		expect(world.active?.scene?.step).toBe(SceneStep.Playing);
	});

	it("still finds a shelter whose scene began stirring before the visitor walked on", () => {
		const world = new DirectorWorld(eagerConfig, nearAnchors());
		world.stop(MovementState.LongPause);
		stageDiscovery(world.director, {
			type: DiscoveryType.ShadowPassenger,
			phase: DiscoveryPhase.LeavingUnrevealed,
			x: 0,
			y: 0,
			z: sparkAhead + 4,
			facing: towardsSpark,
			scale: 1,
			body: shelterBody,
			scene: { step: SceneStep.Stirring, time: 0 },
		});

		world.travel(followDelay + frame * 2, 0.5);

		expect(world.director.consumeReveal()).toBe(DiscoveryType.ShadowPassenger);
	});

	it("turns a placed shelter's opening towards the visitor, who finds it by waiting", { timeout: slowTestTimeout }, () => {
		const type = DiscoveryType.ShadowPassenger;
		const config = withConfig({ discoveries: { minimumInterval: 0, busShelter: { notBefore: 0 } } }, eagerConfig);
		let placed = 0;
		let found = 0;

		for (let seed = 1; seed <= 40 && placed < 3; seed++) {
			const simulation = new Simulation(seed, () => config, { discoveryTypes: [type] });
			simulation.discoveries.setBody(type, shelterBody);
			travelThenPause(simulation, 4, 0);
			runUntil(simulation, 2, () => simulation.discoveries.active !== null);
			const active = simulation.discoveries.active;
			if (!active)
				continue;

			placed++;
			runUntil(simulation, 10, () => isRevealed(active));
			if (!isRevealed(active))
				continue;

			found++;
			expect(facesOpening(active.x, active.z, active.facing, simulation.rig.position)).toBe(true);
			expect(active.scene?.step).toBe(SceneStep.Playing);
		}

		expect(placed).toBe(3);
		expect(found).toBe(placed);
	});

	describe("with moths that follow the spark", () => {
		const { followReach } = eagerConfig.discoveries.moths;
		const leaving = mothLeavingTime(eagerConfig.discoveries.moths);
		const shelterAhead = 4;

		function swarmingShelter(config = eagerConfig): DirectorWorld {
			const world = new DirectorWorld(config, nearAnchors());
			world.stop(MovementState.LongPause);
			stageDiscovery(world.director, {
				type: DiscoveryType.BogongMoths,
				phase: DiscoveryPhase.Revealed,
				x: 0,
				y: 0,
				z: sparkAhead + shelterAhead,
				facing: towardsSpark,
				scale: 1,
				body: shelterBody,
				scene: { step: SceneStep.Playing, time: 1 },
			});
			return world;
		}

		it("keeps the shelter after the visitor has passed it, while the spark is within reach", () => {
			const world = swarmingShelter();

			world.travel((shelterAhead + followReach - 1) / travelSpeed);

			expect(world.active?.type).toBe(DiscoveryType.BogongMoths);
		});

		it("keeps it while the moths leave once the spark is out of reach, and then lets it go", () => {
			const world = swarmingShelter();
			world.travel((shelterAhead + followReach + 0.5) / travelSpeed);

			world.travel(leaving * 0.8);
			const whileLeaving = world.active?.type;
			world.travel(leaving * 0.4);

			expect(whileLeaving).toBe(DiscoveryType.BogongMoths);
			expect(world.active).toBeNull();
		});

		it("still lets it go with the motion scale at 0, where the moths leave at the slowest pace", () => {
			const world = swarmingShelter(withConfig({ accessibility: { motionScale: 0 } }, eagerConfig));
			world.travel((shelterAhead + followReach + 0.5) / travelSpeed);

			world.travel((leaving / scenePace(0)) * 1.1);

			expect(world.active).toBeNull();
		});

		it("places nothing else while the moths follow the spark", () => {
			const world = new DirectorWorld(cueAndPauseConfig, nearAnchors());
			world.stop(MovementState.LongPause);
			stageDiscovery(world.director, {
				type: DiscoveryType.BogongMoths,
				phase: DiscoveryPhase.Revealed,
				x: 0,
				y: 0,
				z: sparkAhead + shelterAhead,
				facing: towardsSpark,
				scale: 1,
				body: shelterBody,
				scene: { step: SceneStep.Playing, time: 1 },
			});

			world.travel((shelterAhead + followReach - 1) / travelSpeed);
			world.stop(MovementState.LongPause);
			world.hold(1);

			expect(world.active?.type).toBe(DiscoveryType.BogongMoths);
		});
	});
});

describe("DiscoveryDirector fixed placement", () => {
	const fixed = { type: DiscoveryType.Wombat, ahead: 6, side: 3 };
	// Every roll succeeds, so only the fixed placement keeps anything else from being placed.
	const config = withConfig({ discoveries: { revealProbability: 1, cueProbability: 1, minimumInterval: 0 } }, eagerConfig);

	function fixedWorld(placement: FixedPlacement = fixed): DirectorWorld {
		return new DirectorWorld(config, nearAnchors(), 1, placement);
	}

	it("places the discovery at its spot, beside the resting view, as soon as the visitor is still", () => {
		const world = fixedWorld();

		world.stop(MovementState.ShortPause);

		expect(world.active).toMatchObject({ type: DiscoveryType.Wombat, x: -3, z: 6, phase: DiscoveryPhase.Hidden });
	});

	it("measures a shelter's spot along the torch's beam rather than the camera's view", () => {
		const world = fixedWorld({ type: DiscoveryType.BogongMoths, ahead: 8, side: 2.5 });

		world.stop(MovementState.ShortPause, Math.PI / 2);

		expect(world.active?.x).toBeCloseTo(8);
		expect(world.active?.z).toBeCloseTo(2.5);
	});

	it("places nothing while the visitor travels, even where a cue would be placed", () => {
		const world = new DirectorWorld(cueingConfig, [groundAnchor(0, sparkAhead + cueAhead)], 1, fixed);

		world.travel(0.2);

		expect(world.active).toBeNull();
	});

	it("places it again at the next stop's spot once the last one has left", () => {
		const world = fixedWorld();
		world.stop(MovementState.LongPause);
		const first = world.active?.id;

		world.travel(10);
		world.input.restingView.z = world.input.rig.position.z;
		world.stop(MovementState.ShortPause);

		expect(world.active?.id).not.toBe(first);
		expect(world.active?.z).toBeCloseTo(world.input.rig.position.z + 6);
	});

	it("puts a discovery that needs a tree on the nearest trunk to its spot", () => {
		const trunk: DiscoveryAnchor = { kind: AnchorKind.TrunkHigh, x: -2, y: 3, z: 7, facing: 0, along: 7, fromTrail: 2 };
		const world = new DirectorWorld(config, [...nearAnchors(), trunk], 1, { ...fixed, type: DiscoveryType.Koala });

		world.stop(MovementState.ShortPause);

		expect(world.active?.type).toBe(DiscoveryType.Koala);
		expect(world.active?.y).toBe(3);
	});
});

describe("DiscoveryDirector overdue bus shelters", () => {
	const { overdue, torchDistance } = defaultConfig.discoveries.busShelter;
	const shelterScenes = [...shelterTypes];
	const others = shelterScenes.filter((type) => type !== DiscoveryType.Yowie);

	// A visitor who has gone this many finds without a shelter, and who only ever rides on along the trail.
	function riding(found: number, seen: readonly DiscoveryType[] = [], seed = 1): Simulation {
		const config = withConfig({ ...noPlants, accessibility: { easyMovement: true }, discoveries: { cueProbability: 0 } });
		const pastFinds = { found: found + 1, shelters: seen, shelterFoundAt: seen.length > 0 ? 1 : null };
		const simulation = new Simulation(seed, () => config, { pastFinds });
		for (const type of shelterTypes)
			simulation.discoveries.setBody(type, shelterBody);
		simulation.ride.start();
		return simulation;
	}

	function rideToShelter(simulation: Simulation): Readonly<ActiveDiscovery> {
		runUntil(simulation, 90, () => simulation.discoveries.active !== null);
		const shelter = simulation.discoveries.active;
		if (!shelter)
			throw new Error("Expected a bus shelter ahead.");
		return shelter;
	}

	function distanceTo(simulation: Simulation, shelter: Readonly<ActiveDiscovery>): number {
		const { x, z } = simulation.spark.position;
		return Math.hypot(shelter.x - x, shelter.z - z);
	}

	// How far ahead of the camera the shelter stands, below 0 once the visitor has passed it.
	function depthOf({ rig }: Simulation, shelter: Readonly<ActiveDiscovery>): number {
		return (shelter.x - rig.position.x) * rig.forward.x + (shelter.z - rig.position.z) * rig.forward.z;
	}

	it("stands one ahead of a visitor on the move only once it is overdue", { timeout: slowTestTimeout }, () => {
		const early = riding(overdue - 2);
		runSimulation(early, 40);

		const shelter = rideToShelter(riding(overdue));

		expect(early.discoveries.active).toBeNull();
		expect(shelter.type).toBe(DiscoveryType.ShadowPassenger);
		expect(shelter.origin).toBe(DiscoveryOrigin.Travel);
	});

	it("turns the torch to it, so a visitor who never stops finds it while it is still ahead", { timeout: slowTestTimeout }, () => {
		for (const seed of [1, 2, 3]) {
			const simulation = riding(overdue, [], seed);
			const shelter = rideToShelter(simulation);
			let drawnFrom = 0;
			runUntil(simulation, 20, () => isRevealed(shelter), () => {
				if (drawnFrom === 0 && simulation.discoveries.drawsTorch)
					drawnFrom = distanceTo(simulation, shelter);
			});

			expect(drawnFrom).toBeGreaterThan(torchDistance - 1);
			expect(drawnFrom).toBeLessThanOrEqual(torchDistance);
			expect(isRevealed(shelter)).toBe(true);
			expect(distanceTo(simulation, shelter)).toBeGreaterThan(4);
			expect(simulation.ride.active).toBe(true);
		}
	});

	it("keeps it standing until the visitor has passed it, then gives the torch back", { timeout: slowTestTimeout }, () => {
		const simulation = riding(overdue);
		const shelter = rideToShelter(simulation);
		let nearest = Infinity;

		runUntil(simulation, 30, () => simulation.discoveries.active?.id !== shelter.id, () => {
			nearest = Math.min(nearest, distanceTo(simulation, shelter));
		});

		expect(nearest).toBeLessThan(5);
		expect(simulation.discoveries.drawsTorch).toBeNull();
	});

	it("lets the moths and the airman finish for a visitor who never stops", { timeout: slowTestTimeout }, () => {
		for (const type of [DiscoveryType.BogongMoths, DiscoveryType.BurningAirman]) {
			const simulation = riding(overdue, shelterScenes.filter((other) => other !== type));
			const shelter = rideToShelter(simulation);
			let drawnBehind = false;

			runUntil(simulation, 60, () => simulation.discoveries.active?.id !== shelter.id, () => {
				if (depthOf(simulation, shelter) < 0)
					drawnBehind ||= simulation.discoveries.drawsTorch !== null;
			});

			expect(shelter.type).toBe(type);
			expect(simulation.discoveries.found).toBe(1);
			expect(drawnBehind).toBe(false);
			expect(shelter.scene?.time).toBeGreaterThan(3);
		}
	});

	it("turns an upright phone's view after the torch, so the shelter is on screen as it is found", { timeout: slowTestTimeout }, () => {
		const phone = 9 / 19.5;
		const at = { x: 0, y: 0 };
		for (const seed of [1, 2, 3]) {
			const simulation = riding(overdue, [], seed);
			simulation.setViewport(phone, defaultConfig.travel.fov);
			const shelter = rideToShelter(simulation);

			runUntil(simulation, 20, () => isRevealed(shelter));

			expect(simulation.rig.project(shelter.x, shelter.y + 1, shelter.z, simulation.viewport, at)).toBe(true);
			expect(Math.abs(at.x)).toBeLessThan(1);
		}
	});

	it("leaves the Yowie waiting on its bench while the visitor rides by", { timeout: slowTestTimeout }, () => {
		const simulation = riding(overdue, others);
		const shelter = rideToShelter(simulation);

		runUntil(simulation, 30, () => simulation.discoveries.active?.id !== shelter.id);

		expect(shelter.type).toBe(DiscoveryType.Yowie);
		expect(shelter.scene?.step).toBe(SceneStep.Waiting);
		expect(simulation.discoveries.found).toBe(0);
	});
});
