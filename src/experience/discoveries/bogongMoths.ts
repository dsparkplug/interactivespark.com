import type { DiscoverySettings } from "../config/schema";
import { SeededRandom } from "../procedural/seededRandom";
import { sceneClock, type ShelterScene } from "../types/ShelterScene";
import { innerRadius, roofUnderside } from "./shelterLayout";

type MothSettings = DiscoverySettings["moths"];

// A real Bogong moth spans about 45 mm. Resting moths are drawn larger so they read from the trail, and flying ones,
// which pass close to the camera, nearer their real size.
export const mothSpan = 0.08;
export const flyingSpan = 0.05;
// Folded at rest, a moth is half its span long.
const restHalfLength = mothSpan * 0.25;

// The resting moths are laid out from the corner where the back wall meets the roof: down the wall, into the roof and
// across either side of the back, in metres along each surface.
const wallReach = 0.7;
const roofReach = 0.8;
const acrossReach = 1.2;
// Each row rests a little closer than a moth's length below the one above, so they overlap like tiles.
const rowStep = 0.03;
const columnStep = 0.03;
const jitter = 0.3;
// The patch is centred a little down the wall, where the visitor sees it best, and grows faster across the wall
// than down it.
const patchCentre = 0.12;
const acrossStretch = 2;
// Overlapping moths rest at slightly different heights off the surface, so they do not flicker through one another.
const liftMin = 0.004;
const liftRange = 0.004;
const headingTwist = 0.35;
// The swarm climbs a little as it heads for the ranges.
const leaveClimb = 0.25;

// Where each moth rests, three values a moth in the shelter's own space, nearest the middle of the patch first.
export interface MothRests {
	position: Float32Array;
	// The way out of the surface it rests on.
	normal: Float32Array;
	// The way its head points, along that surface.
	heading: Float32Array;
	// From 0 at the middle of the patch to 1 at its edge, which sets when it stirs.
	ripple: Float32Array;
}

interface Spot {
	down: number;
	across: number;
	distance: number;
}

function spotsByDistance(random: SeededRandom): Spot[] {
	const spots: Spot[] = [];
	const rows = Math.floor((wallReach + roofReach) / rowStep);
	for (let row = 0; row <= rows; row++) {
		const offset = row % 2 === 0 ? 0 : columnStep / 2;
		for (let across = -acrossReach + offset; across <= acrossReach; across += columnStep) {
			const down = -roofReach + row * rowStep + random.range(-jitter, jitter) * rowStep;
			const shifted = across + random.range(-jitter, jitter) * columnStep;
			spots.push({ down, across: shifted, distance: Math.hypot(down - patchCentre, shifted / acrossStretch) });
		}
	}
	return spots.sort((a, b) => a.distance - b.distance);
}

function write(out: Float32Array, index: number, x: number, y: number, z: number): void {
	out[index * 3] = x;
	out[index * 3 + 1] = y;
	out[index * 3 + 2] = z;
}

// A patch of moths packed on the upper back wall and the roof beside it, the first `count` spots nearest its middle.
// A spot a positive distance down lies on the wall, head up; one a negative distance lies on the roof, head towards
// the wall.
export function layMothRests(count: number, seed: number): MothRests {
	const random = new SeededRandom(seed);
	const spots = spotsByDistance(random).slice(0, count);
	const furthest = spots[spots.length - 1]?.distance ?? 1;
	const rests: MothRests = {
		position: new Float32Array(count * 3),
		normal: new Float32Array(count * 3),
		heading: new Float32Array(count * 3),
		ripple: new Float32Array(count),
	};
	spots.forEach((spot, index) => {
		const angle = Math.PI + spot.across / innerRadius;
		const outX = Math.cos(angle);
		const outZ = Math.sin(angle);
		const lift = liftMin + random.next() * liftRange;
		const twist = random.range(-headingTwist, headingTwist);
		const tangentShare = Math.sin(twist);
		const mainShare = Math.cos(twist);
		if (spot.down >= 0) {
			const radius = innerRadius - lift;
			write(rests.position, index, outX * radius, roofUnderside - restHalfLength - spot.down, outZ * radius);
			write(rests.normal, index, -outX, 0, -outZ);
			write(rests.heading, index, -outZ * tangentShare, mainShare, outX * tangentShare);
		} else {
			const radius = innerRadius - restHalfLength + spot.down;
			write(rests.position, index, outX * radius, roofUnderside - lift, outZ * radius);
			write(rests.normal, index, 0, -1, 0);
			write(rests.heading, index, outX * mainShare - outZ * tangentShare, 0, outZ * mainShare + outX * tangentShare);
		}
		rests.ripple[index] = spot.distance / furthest;
	});
	return rests;
}

// How long the moths stir before the swarm reaches the spark, which is when the card appears.
export function mothStirTime(settings: Readonly<MothSettings>): number {
	return settings.flickerTime + settings.flyTime;
}

// Seconds of motion time since the moths began to stir, or 0 while they wait for the torch.
export function mothClock(scene: Readonly<ShelterScene> | null, settings: Readonly<MothSettings>): number {
	return scene ? sceneClock(scene, mothStirTime(settings)) : 0;
}

// The clock time the swarm is never reached by, while it stays with the spark.
export const neverLeaves = 1e6;
// Seconds each moth takes to turn from its circle into the stream.
export const peelTime = 1.5;

// How far across the ground from the shelter the spark may go before the swarm leaves it, given how far it was when the
// moths stirred. A shelter found from further off than `followReach` still swarms, and the moths stay until the spark
// is `reachMargin` beyond where it stood.
export function mothReach(stirDistance: number, settings: Readonly<MothSettings>): number {
	return Math.max(settings.followReach, stirDistance + settings.reachMargin);
}

// How long the swarm takes to leave once the spark is out of reach: the last moth peels away and flies until it has
// faded out. The shelter is kept until then, so the moths never vanish part way.
export function mothLeavingTime(settings: Readonly<MothSettings>): number {
	return settings.leaveSpread + peelTime + settings.leaveDistance / settings.leaveSpeed;
}

// The way the swarm leaves, climbing a little. The trail runs generally along +z, which the moths take as north, so a
// bearing of 270 sends them west along +x.
export function leaveDirection(bearing: number, out: { x: number; y: number; z: number }): void {
	const radians = (bearing * Math.PI) / 180;
	const length = Math.hypot(1, leaveClimb);
	out.x = -Math.sin(radians) / length;
	out.y = leaveClimb / length;
	out.z = Math.cos(radians) / length;
}
