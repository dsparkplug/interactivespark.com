import type { ExperienceConfig } from "../config/schema";
import { clamp } from "../shared/math";
import { smoothstep } from "../shared/smoothstep";
import { JumpKind } from "../types/JumpKind";
import { TrailDifficulty } from "../types/TrailDifficulty";
import { hash3, hashSeed, unitFromHash } from "./seededRandom";

export type SingletrackSettings = ExperienceConfig["singletrack"];

export interface Boardwalk {
	start: number;
	end: number;
}

// One jump in trail distances: the takeoff rises from start to the lip, the landing runs from the knuckle down to
// the end, and touchdown is where a rider's arc from the lip meets the landing.
export interface Jump {
	start: number;
	lip: number;
	knuckle: number;
	touchdown: number;
	end: number;
	height: number;
	kind: JumpKind;
}

interface JumpLine {
	cell: number;
	present: boolean;
	start: number;
	end: number;
	count: number;
	scale: number;
	difficulty: TrailDifficulty;
}

export function createJump(): Jump {
	return { start: 0, lip: 0, knuckle: 0, touchdown: 0, end: 0, height: 0, kind: JumpKind.TableTop };
}

// The parts of the profile that depend only on the distance along the trail, so a row of points across the trail
// can share them.
export interface ProfileSection {
	bank: number;
	roller: number;
	dip: number;
	gully: number;
	jump: number;
}

const dipSalt = 1;
const dipPlaceSalt = 2;
const bridgeSalt = 3;
const bridgePlaceSalt = 4;
const difficultySalt = 5;
const jumpSalt = 6;
const jumpCountSalt = 7;
const jumpPlaceSalt = 8;
const jumpKindSalt = 9;
const easyShare = 0.35;
const intermediateShare = 0.45;
const gullyShare = 0.8;
const gullyFade = 2.5;
const innerBermShare = 0.5;
const lipSpread = 0.14;
const dipReach = 1.2;
const rollerSetLength = 6.7;
const bridgeApproach = 3;
const gapFace = 0.45;
const jumpLineCache = 3;

function unit(seed: number, cell: number, salt: number): number {
	return unitFromHash(hash3(seed, cell, salt));
}

// The most boardwalks whose middles can lie within a stretch of trail. Their middles are at least a boardwalk and its
// approaches apart, or one cell apart where cells are shorter than that.
export function boardwalkLimit(settings: SingletrackSettings, length: number): number {
	return Math.ceil(length / Math.min(settings.bridgeSpacing, settings.bridgeLength + 2 * bridgeApproach));
}

// The shape of a mountain bike singletrack in trail coordinates: distance along the trail and signed distance to
// its right. It returns height offsets on top of the natural terrain: a narrow packed tread with a small lip of
// spoil, berms banked against the curvature, rollers, drainage dips and the occasional gully crossed by a
// boardwalk, and on graded sections lines of table tops and gap jumps. Features come from hashed cells along the
// trail, so they are deterministic and need no storage.
export class TrailProfile {
	private readonly _seed: number;
	private readonly _settings: SingletrackSettings;
	private readonly _span: Boardwalk = { start: 0, end: 0 };
	private readonly _jump = createJump();
	private readonly _lines: JumpLine[] = Array.from({ length: jumpLineCache }, () => ({
		cell: Number.NaN,
		present: false,
		start: 0,
		end: 0,
		count: 0,
		scale: 1,
		difficulty: TrailDifficulty.Easy,
	}));

	constructor(seed: number, settings: SingletrackSettings) {
		this._seed = seed;
		this._settings = { ...settings };
	}

	get settings(): Readonly<SingletrackSettings> {
		return this._settings;
	}

	// 1 on the tread, 0 off it, with a short soft edge.
	treadMask(lateral: number): number {
		const half = this._settings.width / 2;
		return 1 - smoothstep(half, half + this._settings.edgeSoftness, Math.abs(lateral));
	}

	// 1 across the tread and its shoulders, where the trail has been cut and shaped.
	corridorMask(lateral: number): number {
		const edge = this._settings.width / 2 + this._settings.edgeSoftness;
		return 1 - smoothstep(edge, edge + this._settings.shoulder, Math.abs(lateral));
	}

	// How far either side of the trail the profile changes the ground at a distance along it. Beyond this the
	// offset is effectively zero.
	reach(along: number): number {
		const settings = this._settings;
		const shaped = settings.width / 2 + settings.edgeSoftness + Math.max(settings.shoulder + dipReach, settings.bermWidth);
		return this.gully(along) > 0 ? Math.max(shaped, settings.gullyReach * gullyFade) : shaped;
	}

	// Bank angle in radians for a given curvature; positive tilts the right side down, into a right-hand turn.
	bank(along: number, curvature: number): number {
		return this.bermAngle(curvature) * this.awayFromFeatures(along);
	}

	section(along: number, curvature: number, out: ProfileSection): ProfileSection {
		const away = this.awayFromFeatures(along);
		out.bank = this.bermAngle(curvature) * away;
		out.roller = this.roller(along) * away;
		out.dip = this.dip(along) * away;
		out.gully = this.gully(along);
		out.jump = this.jumpAt(along, this._jump) ? this.jumpShape(this._jump, along) : 0;
		return out;
	}

	offsetInSection(section: ProfileSection, lateral: number): number {
		const settings = this._settings;
		const distance = Math.abs(lateral);
		const tread = this.treadMask(lateral);
		const edge = settings.width / 2 + settings.edgeSoftness;
		const lip = Math.exp(-(((distance - edge) / lipSpread) ** 2));

		let height = -settings.depth * tread + settings.lipHeight * lip * (1 - tread);
		height += this.berm(section.bank, lateral);
		height += section.roller * this.corridorMask(lateral);
		height += section.dip * (1 - smoothstep(edge, edge + settings.shoulder + dipReach, distance));
		height -= section.gully * Math.exp(-((lateral / settings.gullyReach) ** 2));
		height += section.jump * this.corridorMask(lateral);
		return height;
	}

	// Finds the boardwalk spanning a distance along the trail, if there is one. A boardwalk nearly as long as its cell
	// runs on into the next, so the cell before is checked too.
	boardwalkAt(along: number, out: Boardwalk): boolean {
		const half = this._settings.bridgeLength / 2;
		const cell = Math.floor(along / this._settings.bridgeSpacing);
		for (let candidate = cell; candidate >= cell - 1; candidate--) {
			const centre = this.boardwalkCentre(candidate);
			if (Number.isNaN(centre) || Math.abs(along - centre) > half)
				continue;

			out.start = centre - half;
			out.end = centre + half;
			return true;
		}
		return false;
	}

	// The boardwalks whose middles lie between two distances along the trail.
	boardwalksCentredIn(from: number, to: number): Boardwalk[] {
		const { bridgeSpacing, bridgeLength } = this._settings;
		const spans: Boardwalk[] = [];
		for (let cell = Math.floor(from / bridgeSpacing); cell <= Math.floor(to / bridgeSpacing); cell++) {
			const centre = this.boardwalkCentre(cell);
			if (centre >= from && centre < to)
				spans.push({ start: centre - bridgeLength / 2, end: centre + bridgeLength / 2 });
		}
		return spans;
	}

	// The difficulty the trail is graded at a distance along it. Each section of trail carries one grade, so the
	// markers along it agree.
	difficultyAt(along: number): TrailDifficulty {
		return this.sectionDifficulty(Math.floor(along / this._settings.markerSectionLength));
	}

	private sectionDifficulty(section: number): TrailDifficulty {
		const roll = unit(this._seed, section, difficultySalt);
		if (roll < easyShare)
			return TrailDifficulty.Easy;
		if (roll < easyShare + intermediateShare)
			return TrailDifficulty.Intermediate;
		return TrailDifficulty.Difficult;
	}

	// True on a boardwalk or on its approaches, where the trail is kept clear.
	nearBoardwalk(along: number): boolean {
		return this.awayFromBoardwalk(along) < 1;
	}

	// True on a jump line or on its approaches, where the trail is kept clear.
	nearJump(along: number): boolean {
		return this.awayFromJumps(along) < 1;
	}

	// Finds the jump covering a distance along the trail, if there is one.
	jumpAt(along: number, out: Jump): boolean {
		const line = this.jumpLine(Math.floor(along / this._settings.jumpSpacing));
		if (!line.present || along < line.start || along >= line.end)
			return false;

		let start = line.start;
		for (let index = 0; index < line.count; index++) {
			this.layJump(line, index, start, out);
			if (along < out.end)
				return along >= start;

			start = out.end + this._settings.jumpLineGap;
		}
		return false;
	}

	// The full rise and fall of the jump at a distance along the trail, from the floor of a gap to the top of the
	// takeoff, or 0 off the jumps.
	jumpRelief(along: number): number {
		return this.jumpAt(along, this._jump) ? this._jump.height + this._settings.gapDepth : 0;
	}

	// The touchdown of the last jump landed within a distance behind a point, or -Infinity if there is none.
	landingBehind(along: number, reach: number): number {
		const spacing = this._settings.jumpSpacing;
		const jump = this._jump;
		let landing = Number.NEGATIVE_INFINITY;
		for (let cell = Math.floor((along - reach) / spacing); cell <= Math.floor(along / spacing); cell++) {
			const line = this.jumpLine(cell);
			let start = line.start;
			for (let index = 0; line.present && index < line.count; index++) {
				this.layJump(line, index, start, jump);
				if (jump.touchdown <= along && jump.touchdown >= along - reach)
					landing = Math.max(landing, jump.touchdown);
				start = jump.end + this._settings.jumpLineGap;
			}
		}
		return landing;
	}

	// The height a jump raises the centreline: a takeoff that steepens to the lip, a flat deck or a dug gap with
	// steep faces, and a landing that rolls away from the knuckle.
	private jumpShape(jump: Jump, along: number): number {
		if (along < jump.lip) {
			const t = (along - jump.start) / (jump.lip - jump.start);
			return jump.height * t * t;
		}
		if (along >= jump.knuckle)
			return jump.height * (0.5 + 0.5 * Math.cos((Math.PI * (along - jump.knuckle)) / (jump.end - jump.knuckle)));
		if (jump.kind === JumpKind.TableTop)
			return jump.height;

		const face = Math.min(gapFace, (jump.knuckle - jump.lip) / 2);
		const open = smoothstep(jump.lip, jump.lip + face, along) - smoothstep(jump.knuckle - face, jump.knuckle, along);
		return jump.height - (jump.height + this._settings.gapDepth) * open;
	}

	private jumpKind(line: JumpLine, index: number): JumpKind {
		if (line.difficulty !== TrailDifficulty.Difficult)
			return JumpKind.TableTop;
		const draw = unitFromHash(hashSeed(this._seed, line.cell, jumpKindSalt, index));
		return draw < this._settings.gapShare ? JumpKind.Gap : JumpKind.TableTop;
	}

	private jumpLength(kind: JumpKind, scale: number): number {
		const { takeoffLength, tableLength, gapLength, landingLength } = this._settings;
		return (takeoffLength + (kind === JumpKind.Gap ? gapLength : tableLength) + landingLength) * scale;
	}

	private layJump(line: JumpLine, index: number, start: number, out: Jump): void {
		const settings = this._settings;
		out.kind = this.jumpKind(line, index);
		out.start = start;
		out.lip = start + settings.takeoffLength * line.scale;
		out.knuckle = out.lip + (out.kind === JumpKind.Gap ? settings.gapLength : settings.tableLength) * line.scale;
		out.end = out.knuckle + settings.landingLength * line.scale;
		out.touchdown = out.knuckle + (out.end - out.knuckle) * settings.touchdown;
		out.height = settings.jumpHeight * line.scale;
	}

	// The jump line in one cell of trail. Easy sections have none, and a line must lie within one grade and keep
	// clear of boardwalks. Neighbouring cells use different cache slots, so a search across them stays cached.
	private jumpLine(cell: number): JumpLine {
		const line = this._lines[((cell % jumpLineCache) + jumpLineCache) % jumpLineCache];
		if (line === undefined)
			throw new RangeError("Jump line cache slot out of range.");
		if (line.cell === cell)
			return line;

		const settings = this._settings;
		const cellStart = cell * settings.jumpSpacing;
		const room = settings.jumpSpacing - 2 * bridgeApproach;
		line.cell = cell;
		line.present = false;
		line.difficulty = this.difficultyAt(cellStart);
		if (cell <= 0 || unit(this._seed, cell, jumpSalt) >= settings.jumpChance || line.difficulty === TrailDifficulty.Easy)
			return line;
		if (!this.gradedThroughout(cellStart, cellStart + room + bridgeApproach, line.difficulty))
			return line;

		line.scale = line.difficulty === TrailDifficulty.Difficult ? settings.difficultJumpScale : 1;
		const wanted = 1 + Math.floor(unit(this._seed, cell, jumpCountSalt) * settings.jumpLineMax);
		let length = 0;
		line.count = 0;
		while (line.count < wanted) {
			const added = this.jumpLength(this.jumpKind(line, line.count), line.scale) + (line.count > 0 ? settings.jumpLineGap : 0);
			if (length + added > room)
				break;

			length += added;
			line.count++;
		}
		line.start = cellStart + bridgeApproach + (room - length) * unit(this._seed, cell, jumpPlaceSalt);
		line.end = line.start + length;
		const margin = settings.bridgeLength / 2 + bridgeApproach;
		line.present = line.count > 0 && this.boardwalksCentredIn(line.start - margin, line.end + margin).length === 0;
		return line;
	}

	private gradedThroughout(start: number, end: number, difficulty: TrailDifficulty): boolean {
		const length = this._settings.markerSectionLength;
		for (let section = Math.floor(start / length); section <= Math.floor(end / length); section++) {
			if (this.sectionDifficulty(section) !== difficulty)
				return false;
		}
		return true;
	}

	// 0 on and between the jumps of a line, rising to 1 a few metres before and after it.
	private awayFromJumps(along: number): number {
		const cell = Math.floor(along / this._settings.jumpSpacing);
		let nearest = Number.POSITIVE_INFINITY;
		for (let neighbour = cell - 1; neighbour <= cell + 1; neighbour++) {
			const line = this.jumpLine(neighbour);
			if (line.present)
				nearest = Math.min(nearest, Math.max(0, line.start - along, along - line.end));
		}
		return smoothstep(0, bridgeApproach, nearest);
	}

	private bermAngle(curvature: number): number {
		const { bermGain, maxBank } = this._settings;
		return clamp(curvature * bermGain, -maxBank, maxBank);
	}

	private awayFromFeatures(along: number): number {
		return Math.min(this.awayFromBoardwalk(along), this.awayFromJumps(along));
	}

	// The middle of the boardwalk in one cell of trail, or NaN if that cell has none. The first cell never has one,
	// so the experience does not open on a bridge.
	private boardwalkCentre(cell: number): number {
		const { bridgeSpacing, bridgeChance, bridgeLength } = this._settings;
		if (cell <= 0 || unit(this._seed, cell, bridgeSalt) >= bridgeChance)
			return Number.NaN;

		const margin = bridgeLength / 2 + bridgeApproach;
		return cell * bridgeSpacing + margin + Math.max(0, bridgeSpacing - 2 * margin) * unit(this._seed, cell, bridgePlaceSalt);
	}

	// 0 on and beside a boardwalk, rising to 1 a few metres away, so berms, rollers and dips ease out before it.
	private awayFromBoardwalk(along: number): number {
		const cell = Math.floor(along / this._settings.bridgeSpacing);
		let nearest = Number.POSITIVE_INFINITY;
		for (let neighbour = cell - 1; neighbour <= cell + 1; neighbour++) {
			const centre = this.boardwalkCentre(neighbour);
			if (!Number.isNaN(centre))
				nearest = Math.min(nearest, Math.abs(along - centre) - this._settings.bridgeLength / 2);
		}
		return smoothstep(0, bridgeApproach, nearest);
	}

	private berm(bank: number, lateral: number): number {
		if (bank === 0)
			return 0;

		const half = this._settings.width / 2;
		const reach = 1 - smoothstep(half, half + this._settings.bermWidth, Math.abs(lateral));
		const inner = Math.sign(lateral) === Math.sign(bank) ? innerBermShare : 1;
		return -Math.tan(bank) * lateral * reach * inner;
	}

	private roller(along: number): number {
		const { rollerAmplitude, rollerWavelength } = this._settings;
		if (rollerAmplitude === 0)
			return 0;

		const phase = (this._seed % 1000) / 1000;
		const set = 0.5 + 0.5 * Math.sin((2 * Math.PI * along) / (rollerWavelength * rollerSetLength) + phase * 2 * Math.PI);
		return rollerAmplitude * Math.sin((2 * Math.PI * along) / rollerWavelength) * smoothstep(0.35, 0.75, set);
	}

	// A shallow trench across the trail with a mound of spoil on its downhill side, so water runs off.
	private dip(along: number): number {
		const { dipSpacing, dipChance, dipDepth, dipLength } = this._settings;
		const cell = Math.floor(along / dipSpacing);
		if (dipDepth === 0 || unit(this._seed, cell, dipSalt) >= dipChance)
			return 0;

		const centre = (cell + 0.25 + 0.5 * unit(this._seed, cell, dipPlaceSalt)) * dipSpacing;
		const t = (along - centre) / dipLength;
		return (-Math.exp(-((t * 2) ** 2)) + 0.6 * Math.exp(-(((t - 0.9) * 2.5) ** 2))) * dipDepth;
	}

	// The depth of a gully beneath the trail. It is a little narrower than the boardwalk, so the deck lands on
	// level ground at each end.
	private gully(along: number): number {
		const span = this._span;
		if (!this.boardwalkAt(along, span))
			return 0;

		const centre = (span.start + span.end) / 2;
		const half = ((span.end - span.start) / 2) * gullyShare;
		const t = Math.min(1, Math.abs(along - centre) / half);
		const shape = 0.5 + 0.5 * Math.cos(Math.PI * t);
		return this._settings.gullyDepth * shape * shape;
	}
}
