import type { ExperienceConfig } from "../config/schema";
import { discoveryDefinitions } from "../discoveries/definitions";
import { fixedAnchor } from "../discoveries/fixedPlacement";
import { type CueBand, findPlacement, type PlacementContext, type ScreenTrack, shelterViewpoint, type TorchBand } from "../discoveries/placement";
import {
	beamOnBody,
	bodyInLight,
	distanceToBody,
	eyeshineDistance,
	findingBrightness,
	pointBody,
	startlesEyes,
	type TorchLight,
	torchOnBody,
	torchOnWholeBody,
} from "../discoveries/reach";
import { overdueShelters, pickWeighted, type SelectionHistory, weighDiscoveries, type WeightedType } from "../discoveries/selection";
import type { Eye } from "../procedural/discoveryViews";
import type { HeightField } from "../procedural/HeightField";
import { SeededRandom } from "../procedural/seededRandom";
import { yawAlong } from "../procedural/yawAlong";
import { degreesToRadians, tanHalfFov } from "../shared/math";
import { copyVec3, type Vec3, vec3 } from "../shared/vec3";
import {
	type ActiveDiscovery,
	AnchorKind,
	type BodyShape,
	type DiscoveryAnchor,
	DiscoveryOrigin,
	DiscoveryPhase,
	type DiscoveryType,
	isDeparting,
	shelterTypes,
} from "../types/Discovery";
import type { FixedPlacement } from "../types/FixedPlacement";
import type { ForestChunk } from "../types/ForestChunk";
import { MovementState } from "../types/MovementState";
import { noPastFinds, type PastFinds } from "../types/PastFinds";
import type { ScreenPoint } from "../types/ScreenPoint";
import { SceneStep } from "../types/ShelterScene";
import type { Viewport } from "../types/Viewport";
import type { CameraRig } from "./CameraRig";
import type { FaintView } from "./faint";
import type { ForestStream } from "./ForestStream";
import { lightSample } from "./LightShape";
import { movementStateFor, type MovementStateMachine } from "./MovementStateMachine";
import { ShelterSceneRunner } from "./ShelterSceneRunner";
import { waitingScene } from "./shelterScenes";
import { settledTorch, SparkLight } from "./SparkLight";

// Only the parts of each collaborator that the director reads, so a test can give it a fixed forest and a settled
// torch.
export interface DirectorInput {
	time: number;
	pauseBegan: boolean;
	travelled: number;
	investigating: boolean;
	movement: Readonly<Pick<MovementStateMachine, "isMoving" | "state">>;
	forest: Readonly<Pick<ForestStream, "slotCount" | "chunkAt">>;
	rig: Readonly<Pick<CameraRig, "position" | "forward" | "project">>;
	track: ScreenTrack["guide"];
	spark: Vec3;
	// Where the spark will settle once the camera has coasted to a stop, which a discovery found while paused is placed
	// around.
	restingSpark: Vec3;
	// Where the camera will have coasted to.
	restingView: Vec3;
	torch: Readonly<TorchLight & Pick<SparkLight, "beamAngle">>;
	// The torch's heading once the camera has coasted to rest and the spark has settled.
	restingHeading: number;
	ground: HeightField;
	guided: boolean;
	viewport: Readonly<Viewport>;
	// Everywhere along the trail ahead that the visitor could stop or glide to, worked out only when it is asked for.
	eyesAhead: () => readonly Eye[];
}

const retryInterval = 0.25;
const cueRollSpacing = 1;
const cueWithinEyeshine = 0.9;
// The beam has as good as finished widening, so nothing more can emerge from beside it.
const nearlyWidened = 0.95;
// A find this far out from the middle of the screen, where 1 is its edge, is far enough in to be seen.
const announceWithin = 0.95;
const pauseStates = [MovementState.ShortPause, MovementState.MediumPause, MovementState.LongPause];
const pauseStagesFrom = new Map(pauseStates.map((state, index) => [state, pauseStates.slice(index)]));
const stateBefore: Record<MovementState, MovementState | null> = {
	[MovementState.Moving]: null,
	[MovementState.ShortPause]: MovementState.Moving,
	[MovementState.MediumPause]: MovementState.ShortPause,
	[MovementState.LongPause]: MovementState.MediumPause,
};

// Told of each attempt to place a discovery, for measuring how often each type finds room.
export interface PlacementObserver {
	// Each type picked in the attempt, with the spot found for it, if any, among the anchors and by the context.
	tried(type: DiscoveryType, origin: DiscoveryOrigin, anchor: DiscoveryAnchor | null, anchors: readonly DiscoveryAnchor[], context: PlacementContext): void;
	attempted(origin: DiscoveryOrigin, placed: boolean): void;
}

// Decides what waits in the dark, and where. A pause places a discovery beside the beam, to emerge as it widens. Travel
// may place a cue ahead, seen only by its glinting eyes, which is revealed once noticed and shown by the torch, or else
// passed by, or leaves if a stop cannot show it. A revealed discovery leaves once the visitor moves on and the
// darkness has closed over it.
export class DiscoveryDirector {
	private readonly _random: SeededRandom;
	private readonly _cueRandom: SeededRandom;
	private readonly _allTypes: readonly DiscoveryType[];
	private readonly _unavailable = new Set<DiscoveryType>();
	private readonly _sample = lightSample();
	private readonly _settled = settledTorch();
	private readonly _before = settledTorch();
	private readonly _cueBand: CueBand = { spark: vec3(), nearest: 0, farthest: 0 };
	private readonly _torchBand: TorchBand = { now: this._settled, before: null, settled: this._settled, lit: 0, found: 0 };
	private readonly _loading = new Set<DiscoveryType>();
	private readonly _bodies = new Map<DiscoveryType, Readonly<BodyShape>>();
	private _types: readonly DiscoveryType[];
	private _cueTypes: readonly DiscoveryType[];
	private readonly _recent: DiscoveryType[] = [];
	private readonly _lastShown = new Map<DiscoveryType, number>();
	private readonly _context: PlacementContext;
	private readonly _anchors: DiscoveryAnchor[] = [];
	private readonly _chunks: ForestChunk[] = [];
	private readonly _candidates: DiscoveryAnchor[] = [];
	private _screenTrack: ScreenTrack | null = null;
	private _active: ActiveDiscovery | null = null;
	private _lastPlaced = Number.NEGATIVE_INFINITY;
	private _placedBefore = Number.NEGATIVE_INFINITY;
	private _pending = false;
	private _attempted = false;
	private _movingTime = 0;
	private _lastAttempt = Number.NEGATIVE_INFINITY;
	private _lastTravelled: number | null = null;
	private _cueDistance = 0;
	private _nextId = 1;
	private _found = 0;
	private readonly _placementFailures: Record<DiscoveryOrigin, number> = {
		[DiscoveryOrigin.Pause]: 0,
		[DiscoveryOrigin.Travel]: 0,
	};
	private _revealed: DiscoveryType | null = null;
	private _cued = false;
	private readonly _findOnScreen: ScreenPoint = { x: 0, y: 0 };
	private _unannounced: { id: number; type: DiscoveryType; waited: number } | null = null;
	private _seenTime = 0;
	private _drawsTorch = false;
	private readonly _fixed: Readonly<FixedPlacement> | null;
	private readonly _scenes = new ShelterSceneRunner();
	observer: PlacementObserver | null = null;
	// After a discovery vanishes, a fixed placement waits for the visitor to move, or it would stand again at once.
	private _awaitingMove = false;
	// Discoveries found on earlier visits, which count towards when a bus shelter may come.
	private readonly _foundBefore: number;
	private readonly _sheltersFound: Set<DiscoveryType>;
	private _shelterFoundAt: number | null;

	constructor(
		seed: number,
		types: readonly DiscoveryType[],
		fixed: Readonly<FixedPlacement> | null = null,
		past: Readonly<PastFinds> = noPastFinds,
	) {
		this._fixed = fixed;
		this._foundBefore = past.found;
		this._sheltersFound = new Set(past.shelters);
		this._shelterFoundAt = past.shelterFoundAt;
		this._random = new SeededRandom(seed);
		this._cueRandom = this._random.fork("cues");
		this._allTypes = [...types];
		this._types = this._allTypes;
		this._cueTypes = types.filter((type) => discoveryDefinitions[type].cue);
		this._context = {
			camera: vec3(),
			forward: vec3(),
			restingView: vec3(),
			cueBand: this._cueBand,
			torchBand: this._torchBand,
			foregroundDistance: 0,
			backgroundDistance: 0,
			sightReach: 0,
			halfFov: 0,
			halfFovVertical: 0,
			viewMargin: 1,
			viewMarginAbove: 1,
			scale: 1,
			body: pointBody,
			largestScale: 1,
			footprint: 0,
			trunkClearance: 0,
			perchClearance: 0,
			webFacing: 1,
			musicTrailReach: 0,
			webNearDistance: 0,
			webFarDistance: 0,
			shelterFacing: 1,
			shelterNearDistance: 0,
			shelterFarDistance: 0,
			shelterMargin: 0,
			chunks: this._chunks,
			plantsShown: true,
			eyes: [],
			preferClearOf: null,
		};
	}

	get active(): Readonly<ActiveDiscovery> | null {
		return this._active;
	}

	get found(): number {
		return this._found;
	}

	// The bus shelter ahead that the torch turns to, or null. A shelter has no eyes to glint and the beam would point past
	// it down the trail, so without this a visitor would ride by in the dark.
	get drawsTorch(): Readonly<ActiveDiscovery> | null {
		return this._drawsTorch ? this._active : null;
	}

	// How far the light is put out, from 0 to 1, which the spark's light takes as its smother.
	get smother(): number {
		return this._scenes.smother;
	}

	get faint(): Readonly<FaintView> {
		return this._scenes.faint;
	}

	get holdsTravel(): boolean {
		return this._scenes.holdsTravel(this._active);
	}

	// Rolls that succeeded but found nowhere to place a discovery: a pause that ended or whose beam finished widening
	// first, or a cue roll with no spot in the band.
	get placementFailures(): Readonly<Record<DiscoveryOrigin, number>> {
		return this._placementFailures;
	}

	// Whether a travel cue has appeared since this was last asked, so it can be announced.
	consumeCue(): boolean {
		const cued = this._cued;
		this._cued = false;
		return cued;
	}

	// Whether stopping now would let the light reveal the travel cue waiting ahead. Only the long pause's light counts:
	// the short pause's beam reaches further, but once the pause deepens a cue the long pause cannot light is let go
	// (see releaseUnreachableCue).
	cueWithinPauseReach(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		const active = this._active;
		if (!active || active.phase !== DiscoveryPhase.Unnoticed)
			return false;

		const { restingSpark, restingHeading, ground } = input;
		const heading = this._drawsTorch ? Math.atan2(active.x - restingSpark.x, active.z - restingSpark.z) : restingHeading;
		const settled = SparkLight.settle(MovementState.LongPause, restingSpark, heading, ground, config, this._settled);
		return this.couldFind(active, restingSpark, input, config) && this.fullyLit(active, settled, config);
	}

	// A found discovery, once it can be seen (see announce).
	consumeReveal(): DiscoveryType | null {
		const revealed = this._revealed;
		this._revealed = null;
		return revealed;
	}

	beamOnActive(torch: Readonly<TorchLight>, config: ExperienceConfig): boolean {
		const active = this._active;
		if (!active)
			return false;

		const { x, y, z, scale, body } = active;
		return beamOnBody(torch, x, y, z, scale, body, this._sample) >= config.light.eyeshineBrightness;
	}

	setAvailable(type: DiscoveryType, available: boolean): void {
		toggle(this._unavailable, type, !available);
		this.updateTypes();
	}

	// A species' body, measured from its model once it has loaded, which the light rules use in place of its middle.
	setBody(type: DiscoveryType, body: Readonly<BodyShape>): void {
		this._bodies.set(type, body);
	}

	// A discovery whose models are still downloading, or failed to, is never placed.
	setLoaded(type: DiscoveryType, loaded: boolean): void {
		toggle(this._loading, type, !loaded);
		this.updateTypes();
	}

	isLoaded(type: DiscoveryType): boolean {
		return !this._loading.has(type);
	}

	// Plants that are not drawn, because their atlas failed to load, no longer keep discoveries from behind them.
	setPlantsShown(shown: boolean): void {
		this._context.plantsShown = shown;
	}

	// A pause's roll is retried for the rest of the pause, as there may briefly be nowhere suitable while the traveller
	// coasts to a stop or the last discovery leaves. A discovery leaves only after a spell of continuous travel, so a
	// small nudge of the pointer never removes it. An unrevealed cue waits to be passed, as it may first be seen from
	// further away than the light can reach, unless the visitor pauses where the light could not reveal it and it is
	// neither pointed at nor still shown by the torch.
	update(input: Readonly<DirectorInput>, dt: number, config: ExperienceConfig): void {
		// The light read last frame's smother, so a discovery that vanishes goes on a frame that is already dark.
		if (this._active?.phase === DiscoveryPhase.Vanishing && this._scenes.fullyDark)
			this.vanish(this._active);
		this._scenes.updateSmother(input, dt, config);
		if (input.movement.isMoving)
			this._awaitingMove = false;
		const active = this._active;
		const attending = input.investigating || !input.movement.isMoving;
		if (active?.phase === DiscoveryPhase.Unnoticed && attending)
			active.phase = DiscoveryPhase.Noticed;
		this._movingTime = input.movement.isMoving && !input.investigating ? this._movingTime + dt : 0;
		if (input.movement.isMoving)
			this.abandonPauseRoll();
		if (active && this._movingTime >= config.discoveries.departGrace)
			startLeaving(active);

		this.updateActive(input, dt, config);
		this._drawsTorch = this._active !== null && !behindCamera(this._active, input)
			&& this._scenes.drawsTorch(this._active, input, config);
		this.announce(input, dt, config);
		if (attending)
			this.recoverLeaving(input);
		// Nothing is placed, cued or rolled for while the light is out or coming back.
		if (this._scenes.blackout) {
			this._pending = false;
			return;
		}
		if (this._fixed) {
			this.placeFixed(this._fixed, input, config);
			return;
		}

		this.rollForCue(input, config);
		const released = !input.movement.isMoving && this.releaseUnreachableCue(input, config);
		if (input.pauseBegan || released)
			this.rollForPause(input, config);
		if (this._pending && this.fullyGrown(input, config))
			this.abandonPauseRoll();
		if (this._pending && !this._active && input.time - this._lastAttempt >= retryInterval) {
			this._lastAttempt = input.time;
			this._attempted = true;
			const weighted = weighDiscoveries(this._types, config.discoveries, this.history(), input.time);
			this._pending = !this.tryPlace(DiscoveryOrigin.Pause, weighted, this._random, input, config);
		}
	}

	// Whenever the visitor is still and nothing else is on show, as a pause would, but with no roll, interval or
	// placement rule, so the same discovery stands at the same spot from wherever they stop. A shelter's scene waits for
	// the torch to light all of it, so its spot is measured along the beam, which is aimed along the trail, rather than
	// the camera's view.
	private placeFixed(fixed: Readonly<FixedPlacement>, input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		if (input.movement.isMoving || this._awaitingMove || !this.hasRoom(config) || !this._types.includes(fixed.type))
			return;
		if (input.time - this._lastAttempt < retryInterval)
			return;

		this._lastAttempt = input.time;
		this.collectAnchors(input.forest);
		const { kinds, scene } = discoveryDefinitions[fixed.type];
		const forward = scene ? input.torch.shape.direction : input.rig.forward;
		const anchor = fixedAnchor(fixed, kinds, input.restingView, forward, input.ground, this._anchors);
		if (anchor)
			this.spawn(fixed.type, DiscoveryOrigin.Pause, anchor, this._random, input, config);
		this._anchors.length = 0;
		this._chunks.length = 0;
	}

	private rollForPause(input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		this._pending = this.shouldPlace(input, config);
		this._attempted = false;
	}

	// Only a roll that looked for a spot and found none counts as a failure, not one that waited for the slot.
	private abandonPauseRoll(): void {
		if (this._pending && this._attempted)
			this._placementFailures[DiscoveryOrigin.Pause]++;
		this._pending = false;
	}

	private updateTypes(): void {
		this._types = this._allTypes.filter((entry) => !this._unavailable.has(entry) && !this._loading.has(entry));
		this._cueTypes = this._types.filter((entry) => discoveryDefinitions[entry].cue);
	}

	private updateActive(input: Readonly<DirectorInput>, dt: number, config: ExperienceConfig): void {
		const active = this._active;
		if (!active)
			return;

		const definition = discoveryDefinitions[active.type];
		const { selfLit } = definition;
		const distance = distanceToBody(active, active.scale, input.spark);
		const { scene } = active;
		// Without eyes to stop for, most visitors ride on past a shelter, so one placed ahead is found on the move as well.
		const foundMoving = scene !== undefined && active.phase === DiscoveryPhase.Unnoticed;
		const revealable = foundMoving || active.phase === DiscoveryPhase.Noticed || active.phase === DiscoveryPhase.Hidden;
		const seen = revealable && (selfLit ? onScreen(active, input) : this.lit(active, input, config));
		this._seenTime = seen ? this._seenTime + dt : 0;
		const seenFor = selfLit ? config.discoveries.selfLitDwell : config.discoveries.types[active.type].findTime;
		if (seen && this._seenTime >= seenFor) {
			// A scene that cannot start yet waits until the torch has lit it for another findTime.
			if (!scene)
				this.reveal(active);
			else if (!this._scenes.stir(active, input, config))
				this._seenTime = 0;
		}
		// A scene under way plays out whether or not the visitor stays, so it is found even if it began leaving unseen.
		const unseen = revealable || active.phase === DiscoveryPhase.LeavingUnrevealed;
		if (this._scenes.update(active, input, dt, config) && unseen) {
			if (definition.scene?.vanishes)
				active.phase = DiscoveryPhase.Vanishing;
			else
				this.reveal(active);
		}

		const behind = behindCamera(active, input);
		if (active.phase === DiscoveryPhase.Fading) {
			const fadeTime = config.discoveries.cueFadeTime;
			active.eyeshineLeft = fadeTime > 0 ? Math.max(0, active.eyeshineLeft - dt / fadeTime) : 0;
			if (behind || (active.eyeshineLeft === 0 && !this.torchStartlesEyes(active, input.torch, config)))
				this._active = null;
			return;
		}
		if (this.waitingToBePassed(active)) {
			if ((behind || distance > eyeshineDistance(config.light)) && !this._scenes.holdsSlot(active, config))
				this._active = null;
			return;
		}

		if (isDeparting(active)
			&& (behind || this.outOfSight(active, distance, input, config))
			&& !this._scenes.holdsSlot(active, config))
			this._active = null;
	}

	private outOfSight(
		active: Readonly<ActiveDiscovery>,
		distance: number,
		input: Readonly<DirectorInput>,
		config: ExperienceConfig,
	): boolean {
		// A shelter found on the move is still ahead, so it stays standing until the visitor has passed it.
		if (active.scene && active.origin === DiscoveryOrigin.Travel)
			return distance > eyeshineDistance(config.light);

		const { departDistance, backgroundDistance, selfLitDepartReach } = config.discoveries;
		if (discoveryDefinitions[active.type].selfLit) {
			const fromCamera = Math.hypot(active.x - input.rig.position.x, active.z - input.rig.position.z);
			return fromCamera > backgroundDistance * selfLitDepartReach;
		}
		return distance > input.torch.shape.glowRadius + departDistance && !this.inAnyLight(active, input);
	}

	// The discovery is found as it goes, and announced once the visitor has come round.
	private vanish(active: ActiveDiscovery): void {
		this.reveal(active);
		this._active = null;
		this._awaitingMove = true;
		this._pending = false;
	}

	private reveal(active: ActiveDiscovery): void {
		active.phase = DiscoveryPhase.Revealed;
		this._found++;
		if (shelterTypes.has(active.type)) {
			this._sheltersFound.add(active.type);
			this._shelterFoundAt = this._found + this._foundBefore;
		}
		this._unannounced = { id: active.id, type: active.type, waited: 0 };
	}

	// A scene in a bus shelter starts once the torch lights its inside from in front, since the light passes through
	// the wall from behind as if it were not there. A scene already under way needs nothing more.
	private lit(active: Readonly<ActiveDiscovery>, input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		return this.couldFind(active, input.spark, input, config) && this.fullyLit(active, input.torch, config);
	}

	// Whether the torch could find it with the spark there, which only a scene that cannot start rules out.
	private couldFind(
		active: Readonly<ActiveDiscovery>,
		spark: Vec3,
		input: Readonly<DirectorInput>,
		config: ExperienceConfig,
	): boolean {
		return !active.scene || this._scenes.couldStart(active, spark, input, config);
	}

	// A narrow screen can have a discovery found off its side, and the view turns to it only once it is found. The
	// find is announced once it is well on screen, or after announceWait if it never is, so none goes uncounted.
	private announce(input: Readonly<DirectorInput>, dt: number, config: ExperienceConfig): void {
		const found = this._unannounced;
		if (!found || this._scenes.blackout)
			return;

		const active = this._active?.id === found.id ? this._active : null;
		const hidden = active !== null && !this.wellOnScreen(active, input);
		if (hidden && found.waited < config.discoveries.announceWait) {
			found.waited += dt;
			return;
		}

		this._revealed = found.type;
		this._unannounced = null;
	}

	// Projected rather than judged across the ground, because the view also tilts towards a discovery.
	private wellOnScreen(active: Readonly<ActiveDiscovery>, input: Readonly<DirectorInput>): boolean {
		const at = this._findOnScreen;
		const y = active.y + ((active.body.bottom + active.body.top) / 2) * active.scale;
		return input.rig.project(active.x, y, active.z, input.viewport, at)
			&& Math.abs(at.x) <= announceWithin
			&& Math.abs(at.y) <= announceWithin;
	}

	// A revealed discovery that began leaving while still ahead, such as a cue the visitor carries on towards, stays if
	// the visitor stops while it is still lit, so it can be pointed at again rather than holding the slot as it leaves.
	// A bus shelter cannot slip away unseen, so one walked up to before its scene started waits for the torch again.
	private recoverLeaving(input: Readonly<DirectorInput>): void {
		const active = this._active;
		const waitingShelter = active?.phase === DiscoveryPhase.LeavingUnrevealed && active.scene?.step === SceneStep.Waiting;
		if (active && waitingShelter && this.inAnyLight(active, input))
			active.phase = DiscoveryPhase.Hidden;
		if (active?.phase !== DiscoveryPhase.Leaving)
			return;
		if (discoveryDefinitions[active.type].selfLit || this.inAnyLight(active, input))
			active.phase = DiscoveryPhase.Revealed;
	}

	// A discovery counts as found once the torch lights all of its body as brightly as puts its eyes out. Its eyes go
	// out earlier, as soon as any part is lit, so it is seen before it is found.
	private fullyLit(active: Readonly<ActiveDiscovery>, torch: Readonly<TorchLight>, config: ExperienceConfig): boolean {
		const { type, x, y, z, scale, body } = active;
		return torchOnWholeBody(torch, x, y, z, scale, body, this._sample) >= findingBrightness(type, config.light, config.discoveries);
	}

	// A cue that no stage of the pause's settled light still to come will reveal would hold the only slot until it is passed, so the
	// pause would bring nothing. It fades out, unless the visitor is reaching for it and the glide may yet bring it
	// within reach, or the torch still shows it while the light is still changing, as the moving beam does from beyond
	// the pause's reach until it shortens. Once the light has settled, a cue it only partly lights is let go.
	// It was never found, so the minimum interval runs from the discovery before it. A bus shelter is too large to fade
	// from view, so it stays to be passed. Returns whether the cue left.
	private releaseUnreachableCue(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		const active = this._active;
		if (!active || active.scene || !this.waitingToBePassed(active) || input.investigating)
			return false;
		if (!this.fullyGrown(input, config) && this.torchStartlesEyes(active, input.torch, config))
			return false;

		const { restingSpark, restingHeading, ground } = input;
		for (const state of pauseStagesFrom.get(input.movement.state) ?? pauseStates) {
			const settled = SparkLight.settle(state, restingSpark, restingHeading, ground, config, this._settled);
			if (this.fullyLit(active, settled, config))
				return false;
		}

		active.phase = DiscoveryPhase.Fading;
		this._lastPlaced = this._placedBefore;
		return true;
	}

	// Once the light has grown as far as it will, a discovery placed now could never emerge from the dark. Judging by
	// what the beam has left to change rather than by its width keeps placing when the beam does not widen on pausing.
	private fullyGrown(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		const settled = config.light.beamAngle[MovementState.LongPause];
		const left = Math.abs(settled - input.torch.beamAngle);
		return input.movement.state === MovementState.LongPause && left <= settled * (1 - nearlyWidened);
	}

	// Whether any of the body shows in the torch, as brightly as begins to put its eyes out.
	private torchStartlesEyes(active: Readonly<ActiveDiscovery>, torch: Readonly<TorchLight>, config: ExperienceConfig): boolean {
		const { type, x, y, z, scale, body } = active;
		const onBody = torchOnBody(torch, x, y, z, scale, body, this._sample);
		return startlesEyes(onBody, findingBrightness(type, config.light, config.discoveries));
	}

	// A discovery vanishes when it leaves, so it waits until no part of it is in the torch at all.
	private inAnyLight(active: Readonly<ActiveDiscovery>, input: Readonly<DirectorInput>): boolean {
		return bodyInLight(input.torch.shape, active.x, active.y, active.z, active.scale, active.body, this._sample);
	}

	// Whether another discovery may be placed: nothing is on show, or the one on show is leaving and nothing holds it.
	private hasRoom(config: ExperienceConfig): boolean {
		return !this._active || (isDeparting(this._active) && !this._scenes.holdsSlot(this._active, config));
	}

	private waitingToBePassed(active: ActiveDiscovery): boolean {
		return active.phase === DiscoveryPhase.Unnoticed || active.phase === DiscoveryPhase.Noticed;
	}

	private shouldPlace(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		const settings = config.discoveries;
		if (!this.hasRoom(config) || !input.guided)
			return false;
		if (input.time - this._lastPlaced < settings.minimumInterval)
			return false;
		return this._random.chance(settings.revealProbability);
	}

	// Rolled for each metre travelled rather than each second, so travelling faster does not bring more cues to the
	// same stretch of trail.
	private rollForCue(input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		const travelled = this._lastTravelled === null ? 0 : Math.max(0, input.travelled - this._lastTravelled);
		this._lastTravelled = input.travelled;
		if (!input.movement.isMoving) {
			this._cueDistance = 0;
			return;
		}

		this._cueDistance += travelled;
		while (this._cueDistance >= cueRollSpacing) {
			this._cueDistance -= cueRollSpacing;
			if (this.placeShelterAhead(input, config)) {
				this._cueDistance = 0;
				this._cued = true;
				return;
			}
			if (!this.mayCue(input, config) || !this._cueRandom.chance(config.discoveries.cueProbability))
				continue;

			const weighted = weighDiscoveries(this._cueTypes, config.discoveries, this.history(), input.time);
			if (this.tryPlace(DiscoveryOrigin.Travel, weighted, this._cueRandom, input, config)) {
				this._cueDistance = 0;
				this._cued = true;
				return;
			}
			this._placementFailures[DiscoveryOrigin.Travel]++;
		}
	}

	// An overdue bus shelter stands at the first site the visitor comes up to, out in the dark, for the light to find as
	// they ride on.
	private placeShelterAhead(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		if (!this.mayPlaceAhead(input, config))
			return false;

		const overdue = overdueShelters(this._types, config.discoveries, this.history(), input.time);
		return overdue.length > 0 && this.tryPlace(DiscoveryOrigin.Travel, overdue, this._cueRandom, input, config);
	}

	private mayCue(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		return config.discoveries.cueProbability > 0 && this._cueTypes.length > 0 && this.mayPlaceAhead(input, config);
	}

	private mayPlaceAhead(input: Readonly<DirectorInput>, config: ExperienceConfig): boolean {
		return !this._active && input.guided && input.time - this._lastPlaced >= config.discoveries.minimumInterval;
	}

	private history(): SelectionHistory {
		return {
			recent: this._recent,
			lastShown: this._lastShown,
			found: this._found + this._foundBefore,
			sheltersFound: this._sheltersFound,
			shelterFoundAt: this._shelterFoundAt,
		};
	}

	// Cues draw from their own random stream, so a cue rolled during travel never changes which discovery a later
	// pause brings.
	private tryPlace(
		origin: DiscoveryOrigin,
		weighted: WeightedType[],
		random: SeededRandom,
		input: Readonly<DirectorInput>,
		config: ExperienceConfig,
	): boolean {
		this.collectAnchors(input.forest);
		this.prepareContext(origin, input, config);
		let placed = false;
		while (weighted.length > 0 && !placed) {
			const type = pickWeighted(weighted, random);
			if (!type)
				break;

			const anchor = this.findAnchor(type, origin, random, input, config);
			this.observer?.tried(type, origin, anchor, this._anchors, this._context);
			if (anchor) {
				this.spawn(type, origin, anchor, random, input, config);
				placed = true;
			} else {
				weighted.splice(weighted.findIndex((entry) => entry.type === type), 1);
			}
		}
		this._anchors.length = 0;
		this._chunks.length = 0;
		this.observer?.attempted(origin, placed);
		return placed;
	}

	private collectAnchors(forest: DirectorInput["forest"]): void {
		const anchors = this._anchors;
		anchors.length = 0;
		this._chunks.length = 0;
		for (let slot = 0; slot < forest.slotCount; slot++) {
			const chunk = forest.chunkAt(slot);
			if (!chunk)
				continue;

			this._chunks.push(chunk);
			for (const anchor of chunk.anchors)
				anchors.push(anchor);
		}
	}

	// The parts of the placement context that are the same for every type tried in one attempt.
	private prepareContext(origin: DiscoveryOrigin, input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		const settings = config.discoveries;
		const context = this._context;
		copyVec3(context.camera, input.rig.position);
		copyVec3(context.forward, input.rig.forward);
		copyVec3(context.restingView, input.restingView);
		context.eyes = input.eyesAhead();
		context.preferClearOf = origin === DiscoveryOrigin.Travel ? this.screenTrack(input, config) : null;
		context.foregroundDistance = settings.foregroundDistance;
		context.backgroundDistance = settings.backgroundDistance;
		context.sightReach = settings.sightReach;
		context.viewMargin = settings.viewMargin;
		context.viewMarginAbove = settings.viewMarginAbove;
		context.perchClearance = settings.bodyClearance;
		context.webFacing = Math.cos(degreesToRadians(settings.web.viewAngle));
		context.musicTrailReach = settings.musicTrailReach;
		context.webNearDistance = settings.web.nearDistance;
		context.webFarDistance = settings.web.farDistance;
		context.shelterFacing = Math.cos(degreesToRadians(settings.busShelter.viewAngle));
		context.shelterNearDistance = settings.busShelter.nearDistance;
		context.shelterFarDistance = settings.busShelter.farDistance;
		context.shelterMargin = settings.busShelter.margin;
		const tanHalfHeight = tanHalfFov(input.viewport);
		context.halfFovVertical = Math.atan(tanHalfHeight);
		// On a narrow screen the beam already lights the whole view, so the dark ring beside it that a pause reveals lies
		// off the sides. A pause discovery is placed as if the screen were wider, and the view turns to show it once it
		// is revealed. A cue must be seen to glint, so it keeps to the screen.
		const aspect = origin === DiscoveryOrigin.Pause
			? Math.max(input.viewport.aspect, settings.placementAspect)
			: input.viewport.aspect;
		context.halfFov = Math.atan(tanHalfHeight * aspect);
	}

	private findAnchor(
		type: DiscoveryType,
		origin: DiscoveryOrigin,
		random: SeededRandom,
		input: Readonly<DirectorInput>,
		config: ExperienceConfig,
	): DiscoveryAnchor | null {
		const typeSettings = config.discoveries.types[type];
		const context = this._context;
		if (origin === DiscoveryOrigin.Travel)
			this.cueBand(input, config);
		else
			this.torchBand(type, input, config);
		context.body = this._bodies.get(type) ?? pointBody;
		context.scale = (typeSettings.scaleMin + typeSettings.scaleMax) / 2;
		context.largestScale = typeSettings.scaleMax;
		context.footprint = typeSettings.footprint * context.largestScale;
		context.trunkClearance = typeSettings.trunkClearance * context.scale;
		const definition = discoveryDefinitions[type];
		const farthest = definition.scene?.farthest?.(config.discoveries) ?? Infinity;
		context.shelterFarDistance = Math.min(config.discoveries.busShelter.farDistance, farthest);
		const rules = origin === DiscoveryOrigin.Travel ? definition.cueRules : definition.rules;
		return findPlacement(this._anchors, rules, context, random, this._candidates);
	}

	// A pause discovery waits in the dark beside the beam, where the beam widening as the pause
	// goes on lights it brightly enough to reveal it. A species with a longer minimum pause is kept out of the light
	// the pause before its minimum brings.
	private torchBand(type: DiscoveryType, input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		const band = this._torchBand;
		const before = stateBefore[movementStateFor(config.discoveries.types[type].minimumPause, config.movement)];
		band.now = input.torch;
		band.before = before === null
			? null
			: SparkLight.settle(before, input.restingSpark, input.restingHeading, input.ground, config, this._before);
		band.settled = SparkLight.settle(
			MovementState.LongPause,
			input.restingSpark,
			input.restingHeading,
			input.ground,
			config,
			this._settled,
		);
		band.lit = config.light.eyeshineBrightness;
		band.found = findingBrightness(type, config.light, config.discoveries);
	}

	private cueBand(input: Readonly<DirectorInput>, config: ExperienceConfig): void {
		const band = this._cueBand;
		copyVec3(band.spark, input.spark);
		band.nearest = Math.max(config.light.cueNearDistance, input.torch.shape.glowRadius);
		band.farthest = Math.min(config.light.cueFarDistance, eyeshineDistance(config.light) * cueWithinEyeshine);
	}

	private screenTrack(input: Readonly<DirectorInput>, config: ExperienceConfig): ScreenTrack {
		const view = (this._screenTrack ??= { guide: input.track, viewport: input.viewport, travel: config.travel });
		view.guide = input.track;
		view.viewport = input.viewport;
		view.travel = config.travel;
		return view;
	}

	// Places the discovery in the dark. It counts as revealed only once the visitor's light finds it.
	private spawn(
		type: DiscoveryType,
		origin: DiscoveryOrigin,
		anchor: DiscoveryAnchor,
		random: SeededRandom,
		input: Readonly<DirectorInput>,
		config: ExperienceConfig,
	): void {
		const now = input.time;
		const typeSettings = config.discoveries.types[type];
		const { scene } = discoveryDefinitions[type];
		// A bus shelter appears only once placed, so its opening is turned to face where the visitor comes to rest, or
		// where they would best stop for one placed ahead.
		const ahead = scene && origin === DiscoveryOrigin.Travel ? shelterViewpoint(anchor, this._context) : null;
		const view = ahead ?? input.restingView;
		const facing = scene ? yawAlong(view.x - anchor.x, view.z - anchor.z) : anchor.facing;
		const scale = random.range(typeSettings.scaleMin, typeSettings.scaleMax);
		const out = anchor.kind === AnchorKind.TrunkHigh ? typeSettings.trunkClearance * scale : 0;
		this._active = {
			id: this._nextId++,
			type,
			x: anchor.x + Math.cos(anchor.facing) * out,
			y: anchor.y,
			z: anchor.z - Math.sin(anchor.facing) * out,
			facing,
			branch: anchor.branch,
			web: anchor.web,
			scale,
			seed: random.nextSeed(),
			origin,
			body: this._bodies.get(type) ?? pointBody,
			phase: origin === DiscoveryOrigin.Pause ? DiscoveryPhase.Hidden : DiscoveryPhase.Unnoticed,
			eyeshineLeft: 1,
			...(scene ? { scene: waitingScene() } : {}),
		};
		this._seenTime = 0;
		this._placedBefore = this._lastPlaced;
		this._lastPlaced = now;
		this._lastShown.set(type, now);
		this._recent.push(type);
		while (this._recent.length > config.discoveries.recentHistory)
			this._recent.shift();
	}
}

function behindCamera(active: Readonly<ActiveDiscovery>, { rig }: Readonly<DirectorInput>): boolean {
	return (active.x - rig.position.x) * rig.forward.x + (active.z - rig.position.z) * rig.forward.z < 0;
}

// Whether the discovery lies within the width of the screen, judged across the ground. A self-lit discovery is found by
// being seen, so it must stay there for a moment, rather than counting the instant it is placed.
function onScreen(active: Readonly<ActiveDiscovery>, input: Readonly<DirectorInput>): boolean {
	const { position, forward } = input.rig;
	const length = Math.hypot(forward.x, forward.z);
	if (length === 0)
		return false;

	const dx = active.x - position.x;
	const dz = active.z - position.z;
	const depth = (dx * forward.x + dz * forward.z) / length;
	const across = (dz * forward.x - dx * forward.z) / length;
	return depth > 0 && Math.abs(across) <= depth * tanHalfFov(input.viewport) * input.viewport.aspect;
}

// A cue the visitor has not revealed waits to be passed instead, and one already leaving carries on.
function startLeaving(active: ActiveDiscovery): void {
	if (active.phase === DiscoveryPhase.Revealed)
		active.phase = DiscoveryPhase.Leaving;
	else if (active.phase === DiscoveryPhase.Hidden)
		active.phase = DiscoveryPhase.LeavingUnrevealed;
}

function toggle(set: Set<DiscoveryType>, type: DiscoveryType, member: boolean): void {
	if (member)
		set.add(type);
	else
		set.delete(type);
}
