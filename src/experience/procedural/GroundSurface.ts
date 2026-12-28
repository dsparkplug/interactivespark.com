import { smoothstep } from "../shared/smoothstep";
import { JumpKind } from "../types/JumpKind";
import type { HeightField } from "./HeightField";
import type { TerrainField } from "./TerrainField";
import { besideSample, type TrailCurve, type TrailLocation, type TrailSample } from "./TrailCurve";
import { type Boardwalk, createJump, type Jump, type ProfileSection, type TrailProfile } from "./TrailProfile";

// A row across the trail at one distance along it: where the centreline is, how high the natural ground is there,
// and the profile values every point in the row shares.
export interface TrailSection {
	along: number;
	x: number;
	z: number;
	heading: number;
	centre: number;
	profile: ProfileSection;
}

const focusBehind = 30;
const focusAhead = 70;
const slopeStep = 0.25;

// The arc a rider flies from the lip of one jump, as height, slope and fall per metre squared beyond the lip, and
// how much steeper it arrives at touchdown than the landing there.
interface Flight {
	start: number;
	lip: number;
	height: number;
	slope: number;
	fall: number;
	landing: number;
	impact: number;
}

export function createTrailSection(): TrailSection {
	return { along: 0, x: 0, z: 0, heading: 0, centre: 0, profile: { bank: 0, roller: 0, dip: 0, gully: 0, jump: 0 } };
}

// The ground as everything else sees it: the natural terrain with the singletrack cut into it. Across the trail
// corridor the cross-slope is levelled towards the height at the centreline, as a trail benched into a hillside
// is, and the profile's tread, berms and features are added on top. Point queries are searched near a focus
// distance along the trail, which the simulation keeps at the traveller. The ride surface is what the camera rides
// on, flying an arc over each jump. The bridged surface is what the spark keeps above, with each gap bridged.
export class GroundSurface implements HeightField {
	readonly terrain: TerrainField;
	readonly trail: TrailCurve;
	readonly profile: TrailProfile;
	readonly bridged: HeightField;
	readonly ride: HeightField;
	private readonly _jump = createJump();
	private readonly _flight: Flight = { start: Number.NaN, lip: 0, height: 0, slope: 0, fall: 0, landing: 0, impact: 0 };
	private readonly _location: TrailLocation = { along: 0, lateral: 0 };
	private readonly _section = createTrailSection();
	private readonly _point: TrailSample = { x: 0, z: 0, heading: 0 };
	private readonly _span: Boardwalk = { start: 0, end: 0 };
	private readonly _rideSpan: Boardwalk = { start: 0, end: 0 };
	private _focus = 0;

	constructor(terrain: TerrainField, trail: TrailCurve, profile: TrailProfile) {
		this.terrain = terrain;
		this.trail = trail;
		this.profile = profile;
		this.bridged = { heightAt: (x, z) => this.bridgedHeightAt(x, z) };
		this.ride = { heightAt: (x, z) => this.rideHeightAt(x, z) };
	}

	setFocus(along: number): void {
		this._focus = along;
	}

	// The height something standing at a point near the focus rests on, including a boardwalk deck.
	heightAt(x: number, z: number): number {
		return this.standingHeight(this.locateNear(x, z), x, z);
	}

	// The ground at a point near the focus with each gap bridged in a straight line from the lip to the knuckle, as
	// if it were a table top. The spark keeps above it, so it skims across a gap rather than dropping in or striking
	// the landing, and never rises onto the arc ahead of the camera.
	bridgedHeightAt(x: number, z: number): number {
		const location = this.locateNear(x, z);
		const ground = this.travelHeight(location, x, z);
		const { along, lateral } = location;
		const jump = this._jump;
		if (!this.profile.jumpAt(along, jump) || jump.kind !== JumpKind.Gap || along < jump.lip || along >= jump.knuckle)
			return ground;

		const lip = this.heightAtTrail(jump.lip, lateral);
		const knuckle = this.heightAtTrail(jump.knuckle, lateral);
		return Math.max(ground, lip + ((knuckle - lip) * (along - jump.lip)) / (jump.knuckle - jump.lip));
	}

	// The height the camera rides on at a point near the focus: the air height, absorbing the landing after
	// touchdown. The camera carries on down at the slope it arrived at, then eases back up to the landing, so its
	// height and slope are continuous at both ends, like a rider's legs taking the landing.
	rideHeightAt(x: number, z: number): number {
		const location = this.locateNear(x, z);
		const height = this.airHeight(location, x, z);
		const along = location.along;
		const jump = this._jump;
		if (!this.profile.jumpAt(along, jump) || along < jump.touchdown)
			return height;

		const absorb = Math.min(this.profile.settings.landingAbsorb, jump.end - jump.touchdown);
		if (along >= jump.touchdown + absorb)
			return height;

		const t = (along - jump.touchdown) / absorb;
		return height + this.flight(jump).impact * absorb * t * (1 - t) * (1 - t);
	}

	private locateNear(x: number, z: number): TrailLocation {
		return this.trail.locate(x, z, this._focus - focusBehind, this._focus + focusAhead, this._location);
	}

	private standingHeight(location: Readonly<TrailLocation>, x: number, z: number): number {
		const ground = this.heightInSection(this.prepareSection(location.along, this._section), location.lateral, x, z);
		return Math.max(ground, this.deckAt(location.along, location.lateral));
	}

	// The standing height as the traveller rolls over it: a boardwalk deck's lift eases in over deckRamp from each
	// end, or over half the deck if that is shorter, so the camera and the spark ride up onto the deck rather than
	// stepping onto it.
	private travelHeight(location: Readonly<TrailLocation>, x: number, z: number): number {
		const ground = this.heightInSection(this.prepareSection(location.along, this._section), location.lateral, x, z);
		const span = this._rideSpan;
		const deck = this.deckIn(location.along, location.lateral, span);
		if (deck === Number.NEGATIVE_INFINITY)
			return ground;

		const settings = this.profile.settings;
		const fromEnd = Math.min(location.along - span.start, span.end - location.along);
		const ramp = Math.min(settings.deckRamp, (span.end - span.start) / 2);
		return Math.max(ground, deck - settings.deckLift * (1 - smoothstep(0, ramp, fromEnd)));
	}

	private airHeight(location: Readonly<TrailLocation>, x: number, z: number): number {
		const ground = this.travelHeight(location, x, z);
		const jump = this._jump;
		if (!this.inFlight(location.along, jump))
			return ground;
		return Math.max(ground, this.flightHeightAt(jump, location.along, location.lateral));
	}

	// True between the lip of a jump and its touchdown.
	airborneAt(along: number): boolean {
		return this.inFlight(along, this._jump);
	}

	// Whether a distance lies in flight over a jump, filling in the jump it lies on.
	private inFlight(along: number, jump: Jump): boolean {
		return this.profile.jumpAt(along, jump) && along >= jump.lip && along < jump.touchdown;
	}

	// The ground at a point, located against the trail between two distances along it.
	groundHeightAt(x: number, z: number, from: number, to: number, location: TrailLocation): number {
		this.trail.locate(x, z, from, to, location);
		return this.heightInSection(this.prepareSection(location.along, this._section), location.lateral, x, z);
	}

	// The ground at a point given in trail coordinates.
	heightAtTrail(along: number, lateral: number): number {
		const section = this.prepareSection(along, this._section);
		const point = besideSample(section, lateral, this._point);
		return this.heightInSection(section, lateral, point.x, point.z);
	}

	prepareSection(along: number, out: TrailSection): TrailSection {
		const sample = this.trail.sample(along, out);
		out.along = along;
		out.centre = this.terrain.heightAt(sample.x, sample.z);
		this.profile.section(along, this.trail.curvatureAt(along), out.profile);
		return out;
	}

	// The ground at a point in a prepared row, given both its offset from the centreline and its world position.
	heightInSection(section: TrailSection, lateral: number, x: number, z: number): number {
		const natural = this.terrain.heightAt(x, z);
		const benched = natural + (section.centre - natural) * this.profile.corridorMask(lateral) * this.profile.settings.bench;
		return benched + this.profile.offsetInSection(section.profile, lateral);
	}

	// Bank angle of the trail at a distance along it, positive leaning into a right-hand turn.
	bankAt(along: number): number {
		return this.profile.bank(along, this.trail.curvatureAt(along));
	}

	// The deck height of a boardwalk at a point in trail coordinates, or -Infinity if there is none there. The deck
	// runs straight between the ground at its two ends, raised a little.
	deckAt(along: number, lateral: number): number {
		return this.deckIn(along, lateral, this._span);
	}

	// The deck height, filling in the span of the boardwalk it lies on.
	private deckIn(along: number, lateral: number, span: Boardwalk): number {
		const settings = this.profile.settings;
		if (Math.abs(lateral) > settings.deckWidth / 2 || !this.profile.boardwalkAt(along, span))
			return Number.NEGATIVE_INFINITY;

		const { start, end } = span;
		const startHeight = this.heightAtTrail(start, 0);
		const endHeight = this.heightAtTrail(end, 0);
		return startHeight + ((endHeight - startHeight) * (along - start)) / (end - start) + settings.deckLift;
	}

	// The height of the arc from the lip of a jump: a parabola, as under gravity, that leaves the lip at its height and
	// slope and comes down on the landing at touchdown. Beside the centreline the jump falls away, so the arc is shifted
	// by how far the ground there lies below the centreline, blended from the lip to touchdown. Without that, a point
	// off to the side would leap up to the arc at the lip and drop at touchdown.
	private flightHeightAt(jump: Readonly<Jump>, along: number, lateral: number): number {
		const flight = this.flight(jump);
		const beyond = along - flight.lip;
		const arc = flight.height + flight.slope * beyond - flight.fall * beyond * beyond;
		if (lateral === 0)
			return arc;

		const share = beyond / (jump.touchdown - jump.lip);
		const lipOffset = this.heightAtTrail(jump.lip, lateral) - flight.height;
		const landingOffset = this.heightAtTrail(jump.touchdown, lateral) - flight.landing;
		return arc + lipOffset + (landingOffset - lipOffset) * share;
	}

	// The arc over a jump, worked out once per jump.
	private flight(jump: Readonly<Jump>): Flight {
		const flight = this._flight;
		if (flight.start === jump.start)
			return flight;

		const span = jump.touchdown - jump.lip;
		const landing = this.heightAtTrail(jump.touchdown, 0);
		const landingSlope = (this.heightAtTrail(jump.touchdown + slopeStep, 0) - landing) / slopeStep;
		flight.start = jump.start;
		flight.lip = jump.lip;
		flight.landing = landing;
		flight.height = this.heightAtTrail(jump.lip, 0);
		flight.slope = (flight.height - this.heightAtTrail(jump.lip - slopeStep, 0)) / slopeStep;
		flight.fall = Math.max(0, (flight.height + flight.slope * span - landing) / (span * span));
		flight.impact = flight.slope - 2 * flight.fall * span - landingSlope;
		return flight;
	}
}
