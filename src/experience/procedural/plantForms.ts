import plantAtlas from "../assets/files/textures/plants/plants.json";
import { addScaledVec3, copyVec3, distanceVec3, setVec3, type Vec3, vec3 } from "../shared/vec3";
import { PlantImage } from "../types/Assets";
import type { PlantColumn, PlantLayers, PlantSpray } from "../types/Plants";
import type { SeededRandom } from "./seededRandom";
import { yawAlong } from "./yawAlong";

// A plant's pieces and the columns that hold them all.
export interface GrownPlant extends PlantLayers {
	columns: PlantColumn[];
}

export interface FrondCount {
	min: number;
	max: number;
}

const fullTurn = Math.PI * 2;
// How far a tip flutters in the wind, with room to spare for every share of the wind.
const flutterRoom = 0.06;
// Each length of stem is this much thinner at its tip, where the next one carries on.
export const stemTaper = 0.75;

// Half the width of the part of an image that shows, on whichever side of its middle is wider, as a share of its size.
export function imageHalfWidth(image: PlantImage): number {
	const { left, right } = plantAtlas.bounds[image];
	return Math.max(0.5 - left, right - 0.5);
}

export function emptyLayers(): PlantLayers {
	return { clumps: [], fronds: [], sprays: [], stems: [] };
}

// A plant with nothing on it yet.
export function seedling(): GrownPlant {
	return { ...emptyLayers(), columns: [] };
}

// Clumps stand a little in the ground, so no gap shows under one on a slope.
const clumpSink = 0.03;

export function growClump(random: SeededRandom, at: Readonly<Vec3>, image: PlantImage, height: number, wind: number): GrownPlant {
	const plant = seedling();
	const y = at.y - height * clumpSink;
	plant.clumps.push({ image, x: at.x, y, z: at.z, height, rotation: random.range(0, Math.PI), tint: random.next(), wind });
	plant.columns.push({ x: at.x, z: at.z, radius: imageHalfWidth(image) * height + flutterRoom, low: y, high: y + height });
	return plant;
}

// A frond's midrib, as a curve with its reach and height both 1. It rises steeply on a short bare stalk, and its blade
// leans outwards and levels off towards the tip.
const frondCurve: readonly (readonly [out: number, up: number])[] = [[0, 0], [0.12, 0.5], [0.42, 1.02], [1, 0.98]];
// The share of the way along the curve where the blade starts.
export const frondBladeStart = 0.2;
const frondTurnJitter = 0.45;
const frondSink = 0.02;
// Each frond comes up on its own from the creeping stem below the ground, this far from the middle of the plant.
const frondBaseSpread = 0.16;
const frondColumns = 8;
// The blade keeps its full width up to this share of the way along it, and then narrows evenly to its tip.
const frondWidestUntil = 0.34;
const frondTipWidth = 0.2;
// How far the sides of a blade hang below its midrib, as a share of half its width.
export const frondDroop = 0.3;

// How wide a frond's blade is drawn at a share of the way along it, as a share of its widest. Everything in its image is
// inside this outline, which leaves out most of the clear corners.
export function frondOutline(along: number): number {
	const past = Math.max(0, along - frondWidestUntil) / (1 - frondWidestUntil);
	return 1 - (1 - frondTipWidth) * past;
}

// A point on a frond's midrib. Out is along x and up is along y.
export function frondPoint(t: number, out: Vec3): Vec3 {
	const s = 1 - t;
	const weights = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
	let x = 0;
	let y = 0;
	frondCurve.forEach(([pointX, pointY], i) => {
		x += pointX * (weights[i] ?? 0);
		y += pointY * (weights[i] ?? 0);
	});
	return setVec3(out, x, y, 0);
}

const frondAt = vec3();

export function growBracken(
	random: SeededRandom,
	at: Readonly<Vec3>,
	height: number,
	fronds: Readonly<FrondCount>,
	wind: number,
): GrownPlant {
	const plant = seedling();
	const count = random.int(fronds.min, fronds.max);
	const firstTurn = random.range(0, fullTurn);
	for (let i = 0; i < count; i++) {
		const yaw = firstTurn + (i / count) * fullTurn + random.range(-frondTurnJitter, frondTurnJitter);
		const frondHeight = height * random.range(0.6, 1);
		const reach = frondHeight * random.range(0.45, 1.15);
		const width = frondHeight * random.range(0.78, 0.95);
		const y = at.y - frondSink;
		const apart = random.range(0, frondBaseSpread) * height;
		const baseYaw = yaw + random.range(-1, 1);
		const x = at.x + Math.cos(baseYaw) * apart;
		const z = at.z - Math.sin(baseYaw) * apart;
		plant.fronds.push({ x, y, z, yaw, reach, height: frondHeight, width, tint: random.next(), wind });

		const halfWidth = width * imageHalfWidth(PlantImage.Bracken);
		const droop = halfWidth * frondDroop;
		for (let column = 0; column <= frondColumns; column++) {
			const along = column / frondColumns;
			frondPoint(frondBladeStart + (1 - frondBladeStart) * along, frondAt);
			plant.columns.push({
				x: x + Math.cos(yaw) * frondAt.x * reach,
				z: z - Math.sin(yaw) * frondAt.x * reach,
				radius: halfWidth * frondOutline(along) + flutterRoom + frondHeight / frondColumns / 2,
				low: y + frondAt.y * frondHeight - droop - flutterRoom,
				high: y + frondAt.y * frondHeight + flutterRoom * 2,
			});
		}
	}
	plant.columns.push({ x: at.x, z: at.z, radius: height * 0.35, low: at.y, high: at.y + height * 0.8 });
	return plant;
}

export interface ShrubStyle {
	flowers: PlantImage;
	leaves: PlantImage;
	stems: number;
	spraysPerStem: number;
	// The size of a spray, the radius of a stem's foot and how far a stem leans out, as shares of the plant's height.
	spraySize: number;
	stemRadius: number;
	spread: number;
	// How far the top of the plant sways, in metres.
	sway: number;
}

export function shrubPieces({ stems, spraysPerStem }: Readonly<ShrubStyle>): { sprays: number; stems: number } {
	return { sprays: stems * spraysPerStem, stems: stems * stemLengths };
}

// Most of a flowering plant's sprays are in flower.
const flowerSprayShare = 0.7;
const stemLengths = 3;
const shrubSink = 0.06;

// Adds a chain of stem lengths through some points. Each starts at a share of the last one's thickness, which is as
// thick as that one ends unless a share is given.
export function addStem(
	plant: GrownPlant,
	random: SeededRandom,
	points: readonly Readonly<Vec3>[],
	radius: number,
	phase: number,
	swayAt: (point: Readonly<Vec3>) => number,
	taper = stemTaper,
): void {
	const tint = random.next();
	let thickness = radius;
	let start: Readonly<Vec3> | undefined;
	for (const end of points) {
		if (start) {
			const across = Math.hypot(end.x - start.x, end.z - start.z);
			plant.stems.push({
				x: start.x,
				y: start.y,
				z: start.z,
				yaw: yawAlong(end.x - start.x, end.z - start.z),
				pitch: Math.atan2(end.y - start.y, across),
				length: distanceVec3(start, end),
				radius: thickness,
				tint,
				sway: { phase, distance: swayAt(start) },
				tipSway: swayAt(end),
			});
			plant.columns.push({
				x: (start.x + end.x) / 2,
				z: (start.z + end.z) / 2,
				radius: across / 2 + thickness + swayAt(end),
				low: Math.min(start.y, end.y),
				high: Math.max(start.y, end.y),
			});
			thickness *= taper;
		}
		start = end;
	}
}

// How far the tip of a spray curves down and its sides droop, as a share of its size.
export const sprayBend = 0.1;

function sprayColumn(spray: Readonly<PlantSpray>): PlantColumn {
	const across = Math.cos(spray.pitch) * spray.size;
	const rise = Math.sin(spray.pitch) * spray.size;
	const halfWidth = imageHalfWidth(spray.image) * spray.size;
	const bend = sprayBend * 1.5 * spray.size;
	const margin = spray.sway.distance + flutterRoom + bend;
	const edge = halfWidth * Math.abs(Math.cos(spray.pitch));
	// A rolled card's sides reach further along it, seen from above, the more steeply it stands.
	const along = Math.abs(across / 2) + halfWidth * Math.abs(Math.sin(spray.roll) * Math.sin(spray.pitch));
	return {
		x: spray.x + Math.cos(spray.yaw) * across / 2,
		z: spray.z - Math.sin(spray.yaw) * across / 2,
		radius: Math.hypot(along, halfWidth * Math.cos(spray.roll)) + margin,
		low: spray.y + Math.min(0, rise) - edge - bend,
		high: spray.y + Math.max(0, rise) + edge + bend,
	};
}

// How much of each spray's image, from its base, is a thin bare stalk. It breaks up at a distance, which would leave the
// spray floating, so a spray starts that much further back and its stem covers the stalk.
const bareStalks: Partial<Record<PlantImage, number>> = {
	[PlantImage.SilverWattle]: 0.16,
	[PlantImage.SilverWattleLeaves]: 0.2,
	[PlantImage.TeaTree]: 0.1,
	[PlantImage.TeaTreeLeaves]: 0.1,
};

export function addSpray(plant: GrownPlant, spray: PlantSpray): void {
	const back = (bareStalks[spray.image] ?? 0) * spray.size;
	const across = Math.cos(spray.pitch) * back;
	const placed: PlantSpray = {
		...spray,
		x: spray.x - Math.cos(spray.yaw) * across,
		y: spray.y - Math.sin(spray.pitch) * back,
		z: spray.z + Math.sin(spray.yaw) * across,
	};
	plant.sprays.push(placed);
	plant.columns.push(sprayColumn(placed));
}

const stemPoint = vec3();

// A shrub or young tree: several thin stems that fork from one base and lean outwards, with sprays at their tips and
// along their upper parts. The height is to the top of the highest spray.
export function growShrub(
	random: SeededRandom,
	at: Readonly<Vec3>,
	height: number,
	style: Readonly<ShrubStyle>,
	flowering: boolean,
	wind: number,
): GrownPlant {
	const plant = seedling();
	const phase = random.next();
	const base = vec3(at.x, at.y - shrubSink, at.z);
	const spraySize = height * style.spraySize;
	const stemTop = height - spraySize * 0.75;
	const swayAt = (point: Readonly<Vec3>): number => {
		const share = Math.max(0, point.y - at.y) / height;
		return style.sway * share * share;
	};
	const firstTurn = random.range(0, fullTurn);
	for (let stem = 0; stem < style.stems; stem++) {
		const turn = firstTurn + ((stem + random.range(-0.25, 0.25)) / style.stems) * fullTurn;
		// One stem carries the plant's top, and the others stop at different heights below it.
		const top = stemTop * (stem === 0 ? 1 : random.range(0.6, 0.95));
		const lean = height * style.spread * (stem === 0 ? 0.35 : random.range(0.6, 1));
		const alongStem = (t: number, out: Vec3): Vec3 => setVec3(
			out,
			base.x + Math.cos(turn) * lean * Math.pow(t, 1.4),
			base.y + (top + shrubSink) * t,
			base.z - Math.sin(turn) * lean * Math.pow(t, 1.4),
		);
		const points = Array.from({ length: stemLengths + 1 }, (_, i) => alongStem(i / stemLengths, vec3()));
		addStem(plant, random, points, height * style.stemRadius, phase, swayAt);

		for (let i = 0; i < style.spraysPerStem; i++) {
			const t = i === 0 ? 1 : 1 - (i / style.spraysPerStem) * random.range(0.55, 0.75);
			alongStem(t, stemPoint);
			const isTip = i === 0;
			const inFlower = flowering && random.chance(flowerSprayShare);
			addSpray(plant, {
				image: inFlower ? style.flowers : style.leaves,
				x: stemPoint.x,
				y: stemPoint.y,
				z: stemPoint.z,
				yaw: turn + (isTip ? random.range(-0.5, 0.5) : random.range(-1.5, 1.5)),
				pitch: isTip ? random.range(0.95, 1.25) : random.range(0.2, 0.8),
				roll: random.range(-0.7, 0.7),
				size: spraySize * (isTip ? random.range(0.95, 1) : random.range(0.75, 1)),
				tint: random.next(),
				wind,
				sway: { phase, distance: swayAt(stemPoint) },
			});
		}
	}
	return plant;
}

// The lowest that a she-oak's foliage hangs, so there is a clear view under its crown.
export const sheOakClearHeight = 1.8;
const sheOakSink = 0.15;
const sheOakTrunkTop = 0.9;
const sheOakTrunkLengths = 8;
const sheOakTrunkRadius = 0.017;
const sheOakBranches = 11;
const sheOakBranchLengths = 4;
const sheOakSpraysPerBranch = 5;
const sheOakCrownSprays = 7;
const sheOakSpraySize = 0.95;
const sheOakSway = 0.05;

export const sheOakPieces = {
	sprays: sheOakBranches * sheOakSpraysPerBranch + sheOakCrownSprays,
	stems: sheOakTrunkLengths + sheOakBranches * sheOakBranchLengths,
};

// A drooping she-oak: a slightly bent trunk whose branches rise and then droop, hung with long sprays.
export function growSheOak(random: SeededRandom, at: Readonly<Vec3>, height: number, wind: number): GrownPlant {
	const plant = seedling();
	const phase = random.next();
	const bendTurn = random.range(0, fullTurn);
	const bend = height * random.range(0.02, 0.06);
	const floor = at.y + sheOakClearHeight;
	const swayAt = (point: Readonly<Vec3>): number => {
		const share = Math.max(0, point.y - at.y) / height;
		return sheOakSway * share * share;
	};
	const alongTrunk = (t: number, out: Vec3): Vec3 => {
		const offset = Math.sin(t * Math.PI * 1.3) * bend;
		return setVec3(
			out,
			at.x + Math.cos(bendTurn) * offset,
			at.y - sheOakSink + (height * sheOakTrunkTop + sheOakSink) * t,
			at.z - Math.sin(bendTurn) * offset,
		);
	};
	const trunk = Array.from({ length: sheOakTrunkLengths + 1 }, (_, i) => alongTrunk(i / sheOakTrunkLengths, vec3()));
	addStem(plant, random, trunk, height * sheOakTrunkRadius, phase, swayAt);

	const hang = (from: Readonly<Vec3>): void => {
		const size = Math.min(sheOakSpraySize * random.range(0.8, 1.15), from.y - floor);
		if (size < sheOakSpraySize / 2)
			return;

		addSpray(plant, {
			image: PlantImage.SheOak,
			x: from.x,
			y: from.y,
			z: from.z,
			yaw: random.range(0, fullTurn),
			pitch: -Math.PI / 2 + random.range(0.05, 0.3),
			roll: random.range(-Math.PI / 2, Math.PI / 2),
			size,
			tint: random.next(),
			wind,
			sway: { phase, distance: swayAt(from) },
		});
	};

	const firstTurn = random.range(0, fullTurn);
	for (let i = 0; i < sheOakBranches; i++) {
		const t = 0.46 + (i / sheOakBranches) * 0.5 + random.range(0, 0.03);
		const turn = firstTurn + i * 2.4 + random.range(-0.3, 0.3);
		const length = height * (0.28 - (i / sheOakBranches) * 0.16) * random.range(0.85, 1.1);
		const start = alongTrunk(t, vec3());
		const out = vec3(Math.cos(turn), 0, -Math.sin(turn));
		const alongBranch = (share: number): Vec3 => {
			const point = addScaledVec3(copyVec3(vec3(), start), out, length * share);
			point.y += length * (1.1 * share - 1.15 * share * share);
			return point;
		};
		const branch = Array.from({ length: sheOakBranchLengths + 1 }, (_, joint) => alongBranch(joint / sheOakBranchLengths));
		addStem(plant, random, branch, height * sheOakTrunkRadius * 0.3, phase, swayAt);
		for (let spray = 0; spray < sheOakSpraysPerBranch; spray++)
			hang(alongBranch(0.15 + 0.85 * ((spray + random.range(0.4, 1)) / sheOakSpraysPerBranch)));
	}
	for (let i = 0; i < sheOakCrownSprays; i++)
		hang(alongTrunk(1 - i * 0.05, vec3()));
	return plant;
}
