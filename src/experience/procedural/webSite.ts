import type { DiscoverySettings } from "../config/schema";
import { addScaledVec3, normaliseVec3, setVec3, subtractVec3, type Vec3, vec3 } from "../shared/vec3";
import type { RootInstance, TreeInstance } from "../types/ForestChunk";
import type { WebEnd, WebSite } from "../types/WebSite";
import { barkRadius, distanceToSegment, trunkCentreAt } from "./clearance";
import type { SeededRandom } from "./seededRandom";
import { rootNominalRadius, stubPoint, stubRadius, stubSides } from "./stubShape";
import { type TreeForm, treeFormOf, trunkSides } from "./treeForms";
import { yawAlong } from "./yawAlong";

type WebSettings = DiscoverySettings["web"];

// The web is laid out in its own plane: u runs out from the trunk under the stub and v is the height.
interface Flat {
	u: number;
	v: number;
}

// The vertical plane a web hangs in, with the directions along it and square out of it.
interface WebPlane {
	x: number;
	z: number;
	alongX: number;
	alongZ: number;
}

// A side of the space a web hangs in. The distance inside it of a point p is normal · p - offset.
interface Side {
	u: number;
	v: number;
	offset: number;
}

interface Circle extends Flat {
	radius: number;
}

// Where along the stub the outermost thread is tied, just short of its broken end, and where its underside is level
// with the bark, between which the stub is treated as straight.
const tipShare = 0.93;
const innerShare = 0.35;
// The plane runs through the middle of the trunk this far below the stub, so it stays within a leaning trunk.
const planeDrop = 0.5;
// How far off the middle of the trunk the plane may pass, as a share of its radius.
const widestChord = 0.8;
// The lowest thread is tied at least this far below the stub. Any higher, the sides of the space almost meet.
const leastDrop = 0.4;
// The angles either side of the nearest point on each support at which the threads to it leave the hub. Between the
// stub and the trunk they share the angle that is there.
const outerSpread = 0.55;
const innerSpread = 0.3;
const spreadJitter = 0.07;
const searchSteps = 24;

function flatten(plane: WebPlane, point: Vec3): Flat {
	return { u: (point.x - plane.x) * plane.alongX + (point.z - plane.z) * plane.alongZ, v: point.y };
}

function unflatten(plane: WebPlane, point: Flat): Vec3 {
	return vec3(plane.x + plane.alongX * point.u, point.v, plane.z + plane.alongZ * point.u);
}

function sideThrough(a: Flat, b: Flat, inside: Flat, gap: number): Side {
	const length = Math.hypot(b.u - a.u, b.v - a.v);
	const u = -(b.v - a.v) / length;
	const v = (b.u - a.u) / length;
	const sign = (inside.u - a.u) * u + (inside.v - a.v) * v >= 0 ? 1 : -1;
	return { u: u * sign, v: v * sign, offset: (a.u * u + a.v * v) * sign + gap };
}

// The largest circle that fits between three sides.
function incircle(a: Side, b: Side, c: Side): Circle | null {
	const abU = a.u - b.u;
	const abV = a.v - b.v;
	const acU = a.u - c.u;
	const acV = a.v - c.v;
	const determinant = abU * acV - abV * acU;
	if (determinant === 0)
		return null;

	const u = ((a.offset - b.offset) * acV - abV * (a.offset - c.offset)) / determinant;
	const v = (abU * (a.offset - c.offset) - (a.offset - b.offset) * acU) / determinant;
	return { u, v, radius: a.u * u + a.v * v - a.offset };
}

// The share from 0 to 1 at which a value that crosses zero once does so, or null if it never does.
function crossing(valueAt: (share: number) => number): number | null {
	let low = 0;
	let high = 1;
	const atLow = valueAt(low);
	if (atLow * valueAt(high) > 0)
		return null;

	for (let step = 0; step < searchSteps; step++) {
		const middle = (low + high) / 2;
		if (valueAt(middle) * atLow > 0)
			low = middle;
		else
			high = middle;
	}
	return (low + high) / 2;
}

// The flat sides of the drawn wood lie between this share of its corners' radius and all of it. A thread that ends at
// this share is on the bark or just inside it, never short of it.
const trunkFlats = Math.cos(Math.PI / trunkSides);
const stubFlats = Math.cos(Math.PI / stubSides);
// A leaning trunk's flare brings its bark up to a centimetre further in, so threads end this much deeper in it.
const trunkGrip = 0.012;

// Where the plane meets the bark at a share of the tree's height, on the stub's side of the trunk.
function trunkEdge(plane: WebPlane, tree: TreeInstance, form: TreeForm, share: number): Flat | null {
	const centre = trunkCentreAt(tree, form, share * tree.height, vec3());
	const off = (centre.x - plane.x) * plane.alongZ - (centre.z - plane.z) * plane.alongX;
	const radius = barkRadius(tree, form, share * tree.height) * trunkFlats - trunkGrip;
	if (Math.abs(off) > radius * widestChord)
		return null;

	const { u, v } = flatten(plane, centre);
	return { u: u + Math.sqrt(radius * radius - off * off), v };
}

function stubWidth(stub: RootInstance): number {
	return stub.radius / rootNominalRadius;
}

function stubUnderside(plane: WebPlane, stub: RootInstance, share: number): Flat {
	const { u, v } = flatten(plane, stubPoint(stub, share, vec3()));
	return { u, v: v - stubRadius(share) * stubWidth(stub) };
}

// Where a thread from a point below the stub meets its wood, square to the stub at a share of its length.
function stubEnd(stub: RootInstance, share: number, from: Vec3): WebEnd {
	const centre = stubPoint(stub, share, vec3());
	const along = vec3(
		Math.cos(stub.yaw) * Math.cos(stub.pitch),
		Math.sin(stub.pitch),
		-Math.sin(stub.yaw) * Math.cos(stub.pitch),
	);
	const out = subtractVec3(vec3(), from, centre);
	addScaledVec3(out, along, -(out.x * along.x + out.y * along.y + out.z * along.z));
	addScaledVec3(centre, normaliseVec3(out), stubRadius(share) * stubWidth(stub) * stubFlats);
	return { ...centre, sway: 0 };
}

// How far a point is turned from a direction out of the hub, as the sine of the turn times its distance.
function turnedFrom(hub: Flat, angle: number, point: Flat): number {
	return Math.cos(angle) * (point.v - hub.v) - Math.sin(angle) * (point.u - hub.u);
}

// Finds room for a web in the corner between a dead stub and its trunk, facing where it is seen from, or null if a web of the
// smallest size does not fit there. It is the size asked of it wherever the trunk reaches far enough down, so the
// lowest thread is tied as high as that size allows.
export function findWebSite(
	random: SeededRandom,
	stub: RootInstance,
	tree: TreeInstance,
	ground: number,
	towardsSight: Readonly<{ x: number; z: number }>,
	settings: Readonly<WebSettings>,
): WebSite | null {
	const wanted = random.range(settings.radiusMin, settings.radiusMax);
	const jitter = [0, 0, 0, 0].map(() => random.range(-spreadJitter, spreadJitter));
	const seed = random.nextSeed();
	const form = treeFormOf(tree);
	const shareAt = (height: number): number => (height - tree.y) / tree.height;

	const tipCentre = stubPoint(stub, tipShare, vec3());
	const base = stubPoint(stub, 0, vec3());
	const middle = trunkCentreAt(tree, form, shareAt(base.y - planeDrop) * tree.height, vec3());
	const reach = Math.hypot(tipCentre.x - middle.x, tipCentre.z - middle.z);
	const plane: WebPlane = {
		x: middle.x,
		z: middle.z,
		alongX: (tipCentre.x - middle.x) / reach,
		alongZ: (tipCentre.z - middle.z) / reach,
	};

	const tip = stubUnderside(plane, stub, tipShare);
	const inner = stubUnderside(plane, stub, innerShare);
	const topShare = shareAt(base.y);
	const highestShare = shareAt(base.y - leastDrop);
	const lowestShare = shareAt(ground + settings.groundClearance);
	const top = trunkEdge(plane, tree, form, topShare);
	const bottom = trunkEdge(plane, tree, form, lowestShare);
	if (!top || !bottom || lowestShare >= highestShare)
		return null;

	const circleAt = (lowShare: number): Circle | null => {
		const low = trunkEdge(plane, tree, form, lowShare);
		if (!low)
			return null;

		const inside = { u: (tip.u + low.u) / 2, v: (tip.v + low.v) / 2 };
		const corner = { u: top.u, v: inner.v };
		return incircle(
			sideThrough(inner, tip, inside, settings.gap),
			sideThrough(top, bottom, inside, settings.gap),
			sideThrough(tip, low, corner, 0),
		);
	};
	const shareDown = (down: number): number => highestShare + (lowestShare - highestShare) * down;
	const largest = circleAt(lowestShare);
	if (!largest || largest.radius < settings.radiusMin)
		return null;

	// The space grows as the lowest thread goes down, so the thread goes only as far down as the size needs.
	const roomToSpare = (down: number): number => (circleAt(shareDown(down))?.radius ?? 0) - wanted;
	const down = roomToSpare(0) >= 0 ? 0 : crossing(roomToSpare) ?? 1;
	const lowShare = shareDown(down);
	const hub = circleAt(lowShare);
	const low = trunkEdge(plane, tree, form, lowShare);
	if (!hub || !low)
		return null;

	const toStub = Math.atan2(tip.u - inner.u, inner.v - tip.v);
	const toTrunk = Math.atan2(bottom.u - top.u, top.v - bottom.v) + Math.PI;
	const between = (toTrunk - toStub) * innerSpread;
	const [outerJitter = 0, stubJitter = 0, trunkJitter = 0, lowJitter = 0] = jitter;
	const onStub = [toStub - outerSpread + outerJitter, toStub + between + stubJitter].map((angle) => {
		const share = crossing((at) => turnedFrom(hub, angle, stubUnderside(plane, stub, at * tipShare)));
		return share === null ? null : share * tipShare;
	});
	const onTrunk = [toTrunk - between + trunkJitter, toTrunk + outerSpread + lowJitter].map((angle) => {
		const share = crossing((at) => turnedFrom(hub, angle, trunkEdge(plane, tree, form, topShare + (lowShare - topShare) * at) ?? hub));
		return share === null ? null : topShare + (lowShare - topShare) * share;
	});

	const centre = unflatten(plane, hub);
	const stubEnds = [tipShare, ...onStub].map((share) => (share === null ? null : stubEnd(stub, share, centre)));
	const trunkEnds = [...onTrunk, lowShare].map((share) => {
		const edge = share === null ? null : trunkEdge(plane, tree, form, share);
		return share === null || !edge ? null : { ...unflatten(plane, edge), sway: share };
	});
	const [first, second, third] = stubEnds;
	const [fourth, fifth, sixth] = trunkEnds;
	if (!first || !second || !third || !fourth || !fifth || !sixth)
		return null;

	const outX = plane.alongZ;
	const outZ = -plane.alongX;
	const side = outX * towardsSight.x + outZ * towardsSight.z >= 0 ? 1 : -1;
	return {
		hub: centre,
		facing: yawAlong(outX * side, outZ * side),
		radius: hub.radius,
		ends: [first, second, third, fourth, fifth, sixth],
		clearance: settings.clearance,
		perch: stub,
		tree,
		seed,
	};
}

// A point in the web's own space, in metres from the hub: x out of its face, y up, and z across it.
export function toWebSpace(site: Readonly<WebSite>, point: Vec3, out: Vec3): Vec3 {
	const dx = point.x - site.hub.x;
	const dz = point.z - site.hub.z;
	const cos = Math.cos(site.facing);
	const sin = Math.sin(site.facing);
	return setVec3(out, dx * cos - dz * sin, point.y - site.hub.y, dx * sin + dz * cos);
}

// Every point of a web lies within this distance of one of its guards.
export const guardReach = 0.06;
const guardSpacing = guardReach * Math.SQRT2;

// A grid of points over the space between a web's ends, far enough past its edges to cover all of it. The space is
// split into triangles that meet at the hub, because a flared trunk can bend its outline inwards.
export function webGuards(site: Readonly<WebSite>): Vec3[] {
	const hub = vec3();
	const corners = site.ends.map((end) => {
		const { y, z } = toWebSpace(site, end, vec3());
		return vec3(0, y, z);
	});
	const ys = corners.map(({ y }) => y);
	const zs = corners.map(({ z }) => z);
	const acrossX = Math.sin(site.facing);
	const acrossZ = Math.cos(site.facing);
	const point = vec3();
	const points: Vec3[] = [];
	for (let z = Math.min(...zs) - guardReach; z < Math.max(...zs) + guardSpacing; z += guardSpacing) {
		for (let y = Math.min(...ys) - guardReach; y < Math.max(...ys) + guardSpacing; y += guardSpacing) {
			setVec3(point, 0, y, z);
			const covers = corners.some((corner, index) => {
				const next = corners[(index + 1) % corners.length] ?? corner;
				return inTriangle(point, hub, corner, next) || distanceToSegment(point, corner, next) <= guardReach;
			});
			if (covers)
				points.push(vec3(site.hub.x + acrossX * z, site.hub.y + y, site.hub.z + acrossZ * z));
		}
	}
	return points;
}

// Whether a point in the web's plane lies in a triangle there, whichever way round its corners go.
function inTriangle(point: Vec3, a: Vec3, b: Vec3, c: Vec3): boolean {
	const ab = turnFrom(a, b, point);
	const bc = turnFrom(b, c, point);
	const ca = turnFrom(c, a, point);
	return (ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0);
}

function turnFrom(from: Vec3, to: Vec3, point: Vec3): number {
	return (to.z - from.z) * (point.y - from.y) - (to.y - from.y) * (point.z - from.z);
}
