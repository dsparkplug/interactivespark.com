import type { ExperienceConfig } from "../config/schema";
import { discoveryDefinitions } from "../discoveries/definitions";
import { bodyCentre, bodyRadius, distanceToBody, eyeshineDistance } from "../discoveries/reach";
import { clamp, degreesToRadians, tanHalfFov } from "../shared/math";
import { damp } from "../shared/Spring";
import type { Vec3 } from "../shared/vec3";
import { type ActiveDiscovery, DiscoveryPhase, isDeparting, isRevealed } from "../types/Discovery";
import type { ScreenPoint } from "../types/ScreenPoint";
import type { Viewport } from "../types/Viewport";
import { type CameraRig, pointerYaw } from "./CameraRig";
import type { PointerTracker } from "./PointerTracker";
import type { ApproachMeasure, TrackGuide } from "./TrackGuide";

export interface AttentionInput {
	pointer: PointerTracker;
	rig: CameraRig;
	track: TrackGuide;
	viewport: Readonly<Viewport>;
	active: Readonly<ActiveDiscovery> | null;
	spark: Vec3;
	// How far in front of the camera the spark flies, which shrinks as the visitor slows.
	sparkDistance: number;
	// Radians a narrow screen's view already turns to the right while the pointer is held towards a side edge.
	lookYaw: number;
	// Whether easy movement's ride is on.
	riding: boolean;
	// Whether the active discovery is a bus shelter that draws the torch to it.
	drawsTorch: boolean;
}

// Below this glide speed, as a fraction of the maximum travel speed, the glide counts as over.
const glideFinished = 0.01;

// The turn, up to the limit either way, that brings a point at the given tangent off the middle of the view to within
// the given tangent of it, beyond a turn the view already makes.
function turnTowardsAngle(tangent: number, within: number, limit: number, turned = 0): number {
	const angle = Math.atan(tangent) - turned;
	return Math.sign(angle) * clamp(Math.abs(angle) - Math.atan(within), 0, limit);
}

// Holds travel while the visitor points at a discovery near the trail on screen, since pointing away from the trail
// already drops the track factor, until it is revealed and they point back down the track, or a timeout dismisses it.
// Steering towards a noticeable discovery also gives an approach factor, a slow glide that stops near it, and an
// arrival limit that keeps any travel from carrying the visitor past it.
export class AttentionTracker {
	private readonly _viewPoint: ScreenPoint = { x: 0, y: 0 };
	private readonly _trackPoint: ScreenPoint = { x: 0, y: 0 };
	private readonly _measure: ApproachMeasure = { progress: 0, sideways: 0 };
	private _investigating = false;
	private _latched = false;
	private _approach = 0;
	private _arrival = 1;
	private _turn = 0;
	private _tilt = 0;
	private _turnTarget = 0;
	private _tiltTarget = 0;
	private _holdTime = 0;
	private _discoveryId = -1;
	private _dismissedId = -1;
	private _passedId = -1;

	// The pointer rests on a discovery that is lit or glinting.
	get investigating(): boolean {
		return this._investigating;
	}

	// The glide speed towards a discovery, as a fraction of the maximum travel speed.
	get approach(): number {
		return this._approach;
	}

	// A cap on travel speed, as a fraction of the maximum, that stops the visitor before a discovery they steer towards.
	get arrival(): number {
		return this._arrival;
	}

	// Radians the view turns to the right, and tilts up, towards a discovery the visitor points at, or one off the side of
	// a narrow screen that has been revealed or draws the torch.
	get turn(): number {
		return this._turn;
	}

	get tilt(): number {
		return this._tilt;
	}

	// Lets the ride go on past the discovery that has halted it, for as long as the ride is on.
	passBy(): void {
		this._passedId = this._discoveryId;
	}

	// Returns the cap on the travel factors, which is 1 unless the rule holds travel.
	update(input: Readonly<AttentionInput>, dt: number, config: ExperienceConfig): number {
		this._turnTarget = 0;
		this._tiltTarget = 0;
		const cap = this.attend(input, dt, config);
		if (input.drawsTorch && this._turnTarget === 0)
			this.followTorch(input, config);
		const rate = config.travel.approachTurnRate;
		this._turn = damp(this._turn, this._turnTarget, rate, dt);
		this._tilt = damp(this._tilt, this._tiltTarget, rate, dt);
		return cap;
	}

	private attend(input: Readonly<AttentionInput>, dt: number, config: ExperienceConfig): number {
		const { pointer, rig, track, viewport, active, spark } = input;
		const settings = config.movement;
		if (!input.riding)
			this._passedId = -1;
		if (!active || active.id === this._passedId || isDeparting(active) || !this.noticeable(active, spark, config))
			return this.stop();

		if (active.id !== this._discoveryId) {
			this._discoveryId = active.id;
			this._holdTime = 0;
			this._latched = false;
		}

		const centreY = active.y + bodyCentre * active.scale;
		if (!rig.project(active.x, centreY, active.z, viewport, this._viewPoint))
			return this.stop();

		// A discovery slides outwards on screen as the visitor glides towards it, so a pointer left where it was still
		// counts as on it until the visitor moves it. Far down the trail a discovery often sits where a pointer following
		// the trail already is, so beyond investigateDistance it counts only once the visitor moves the pointer onto it,
		// off the trail itself.
		const toX = this._viewPoint.x - pointer.x;
		const toY = this._viewPoint.y - pointer.y;
		const moving = pointer.speed >= config.travel.restSpeed;
		const movingTowards = moving && pointer.velocityX * toX + pointer.velocityY * toY >= 0;
		if (Math.hypot(toX, toY) <= settings.investigateRadius) {
			const near = distanceToBody(active, active.scale, spark) <= settings.investigateDistance;
			if (near || (movingTowards && track.onTrack < 1))
				this._latched = true;
		} else if (moving || pointer.away) {
			this._latched = false;
		}
		const pointing = this._latched;
		const dismissed = active.id === this._dismissedId;
		this._investigating = pointing && !dismissed;
		const inTrackView = track.view.project(active.x, centreY, active.z, viewport, this._trackPoint);
		// A screen narrower than placementAspect can have a pause discovery revealed off its side, so the view turns to
		// show it. A self-lit one is found by being seen, so the view turns to it before it is revealed. A wider screen
		// places on screen, though the camera's pointer yaw can leave it off this reference view.
		const waitingToBeSeen = discoveryDefinitions[active.type].selfLit && active.phase === DiscoveryPhase.Hidden;
		const offSide = viewport.aspect < config.discoveries.placementAspect
			&& (isRevealed(active) || waitingToBeSeen)
			&& !dismissed
			&& Math.abs(this._trackPoint.x) > config.travel.approachViewEdge;
		if ((this._investigating || offSide) && inTrackView)
			this.turnTowards(this._trackPoint, viewport, input.lookYaw + pointerYaw(pointer.x, config.travel), config.travel);
		const steering = this.updateApproach(active, centreY, inTrackView, pointing, input, config);
		// Dismissing releases the hold and the glide, but still pointing at the discovery keeps the visitor from
		// travelling into it.
		if (dismissed) {
			this._approach = 0;
			return 1;
		}

		// Only a pointer moved back down the track dismisses the discovery. A finger lifted to stop leaves the guide
		// resting over the trail, and the visitor must still be able to reach for what the pause revealed.
		if (!this._investigating) {
			if (isRevealed(active) && !steering && track.onTrack >= settings.moveFactor && moving && !movingTowards)
				return this.dismiss(active);

			return 1;
		}

		if (!inTrackView)
			return 1;

		// A discovery clear of the trail is never dismissed by the timeout, but pointing at it still holds travel to the
		// glide, so the pointer overlapping the trail does not carry the visitor faster than the glide.
		if (track.clearOfTrack(active.x, centreY, active.z, viewport, config.travel))
			return settings.investigateFactor;

		if (this._approach < glideFinished)
			this._holdTime += dt;
		if (this._holdTime > settings.investigateTimeout)
			return this.dismiss(active);

		return settings.investigateFactor;
	}

	// The glide runs at one speed with the pointer on the discovery or part way to it, measured in the track's
	// reference view so the camera turning towards the pointer cannot feed back into it. While the visitor steers
	// towards it, the arrival limit stops travel before the spark comes within the standoff of the body's nearest edge,
	// and before the discovery would pass the edge of the view the visitor sees. On a narrow screen the pointer turns
	// that view a long way, so the reference view would put a discovery in plain sight off its edge. Returns whether
	// the visitor is steering towards it.
	private updateApproach(
		active: Readonly<ActiveDiscovery>,
		centreY: number,
		inTrackView: boolean,
		pointing: boolean,
		input: Readonly<AttentionInput>,
		config: ExperienceConfig,
	): boolean {
		const { pointer, track, sparkDistance } = input;
		this._approach = 0;
		this._arrival = 1;
		const travel = config.travel;
		if (pointer.braking || !inTrackView)
			return false;

		const inCorridor = !pointing && this.inCorridor(this._trackPoint, pointer, track, travel);
		if (!pointing && !(inCorridor && track.onTrack < 1))
			return false;

		const view = track.view.position;
		const depth = track.view.depthOf(active.x, centreY, active.z);
		const acrossSquared = Math.max(0, (active.x - view.x) ** 2 + (centreY - view.y) ** 2 + (active.z - view.z) ** 2 - depth * depth);
		const stopAt = sparkDistance + travel.approachStandoff + bodyRadius(active.type, active.scale, config.discoveries);
		const beforeSpark = Math.max(0, depth - Math.sqrt(Math.max(0, stopAt * stopAt - acrossSquared)));
		const offCentre = Math.max(Math.abs(this._viewPoint.x), Math.abs(this._viewPoint.y));
		const remaining = clamp(depth * (1 - offCentre / travel.approachViewEdge), 0, beforeSpark);
		if (travel.maxSpeed > 0)
			this._arrival = Math.min(1, Math.sqrt(2 * travel.approachDeceleration * remaining) / travel.maxSpeed);

		// The glide ignores the rest rule, so a pointer left on a discovery still carries the visitor up to it. Within the
		// slowing distance its speed is in proportion to the distance left, so it settles without overshooting even
		// though travel lags behind it.
		this._approach = pointer.away ? 0 : travel.approachSpeed * Math.min(1, remaining / travel.approachSlowDistance);
		return true;
	}

	// A discovery near the edge of the view would end the glide before it began, so the view turns towards one the
	// visitor points at, just enough to bring it approachTurnTo of the way in from the edge. The camera's pointer yaw,
	// and a narrow screen's look round, already turn the view towards the pointer, so the turn adds only what they leave.
	private turnTowards(
		point: Readonly<ScreenPoint>,
		viewport: Readonly<Viewport>,
		turned: number,
		travel: ExperienceConfig["travel"],
	): void {
		const tanHalfHeight = tanHalfFov(viewport);
		const tanHalfWidth = tanHalfHeight * viewport.aspect;
		this._turnTarget = turnTowardsAngle(
			point.x * tanHalfWidth,
			tanHalfWidth * travel.approachTurnTo,
			degreesToRadians(travel.approachTurn),
			turned,
		);
		this._tiltTarget = turnTowardsAngle(
			point.y * tanHalfHeight,
			tanHalfHeight * travel.approachTurnTo,
			degreesToRadians(travel.approachTilt),
		);
	}

	// A shelter ahead draws the torch off the side of a narrow screen, so the view follows it.
	private followTorch(input: Readonly<AttentionInput>, config: ExperienceConfig): void {
		const { active, track, viewport, lookYaw, pointer } = input;
		if (!active || viewport.aspect >= config.discoveries.placementAspect)
			return;

		const centreY = active.y + bodyCentre * active.scale;
		if (track.view.project(active.x, centreY, active.z, viewport, this._trackPoint)
			&& Math.abs(this._trackPoint.x) > config.travel.approachViewEdge)
			this.turnTowards(this._trackPoint, viewport, lookYaw + pointerYaw(pointer.x, config.travel), config.travel);
	}

	private inCorridor(
		discovery: Readonly<ScreenPoint>,
		pointer: PointerTracker,
		track: TrackGuide,
		travel: ExperienceConfig["travel"],
	): boolean {
		const measure = this._measure;
		return track.measureApproach(discovery.x, discovery.y, pointer.x, pointer.y, travel, measure)
			&& measure.progress >= 0
			&& measure.progress <= 1
			&& measure.sideways <= travel.approachWidth;
	}

	// Anything revealed, or near enough to the spark for its eyes to glint, can be investigated.
	private noticeable(active: Readonly<ActiveDiscovery>, spark: Vec3, config: ExperienceConfig): boolean {
		return isRevealed(active) || distanceToBody(active, active.scale, spark) < eyeshineDistance(config.light);
	}

	private dismiss(active: Readonly<ActiveDiscovery>): number {
		this._dismissedId = active.id;
		return this.stop();
	}

	private stop(): number {
		this._investigating = false;
		this._latched = false;
		this._approach = 0;
		this._arrival = 1;
		return 1;
	}
}
