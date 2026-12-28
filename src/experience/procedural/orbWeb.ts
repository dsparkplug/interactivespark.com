import type { DiscoverySettings } from "../config/schema";
import { type Vec3, vec3 } from "../shared/vec3";
import type { WebSite } from "../types/WebSite";
import { SeededRandom } from "./seededRandom";
import { toWebSpace } from "./webSite";

type WebSettings = DiscoverySettings["web"];

// A point where threads meet, in the web's own space (see toWebSpace). `give` is how much of the web's movement it
// takes, from 1 at the hub to 0 on the wood, and `sway` is its share of the tree's height where it is tied to the
// trunk, which sways.
export interface WebNode extends Vec3 {
	give: number;
	sway: number;
}

// A straight length of silk. Strength is its share of the brightness, so some threads show more than others.
export interface WebThread {
	start: WebNode;
	end: WebNode;
	strength: number;
}

// A spider's foot on the web, in the web's own space.
export type WebFoot = Pick<Vec3, "y" | "z">;

// The drawn web's buffers are allocated at this size. Past it, the spiral stops short of the hub.
export const webThreadLimit = 2400;

const fullTurn = Math.PI * 2;
// Each side of the frame lies about this many times the web's radius from the hub. On the open side, where nothing
// but the thread from the stub's tip to the trunk holds it, two corners sit this far either side of its nearest point.
const frameReach = 1.22;
const openCorner = 0.75;
// A frame's corner leaves at least this share of the thread that holds it between it and the wood.
const longestCorner = 0.85;
// How far the sticky spiral reaches: this share of the way to the frame, and no more than this many times the radius.
const spiralFill = 0.9;
const spiralReach = 1.2;
// The spiral stops this far outside the spider's feet, in shares of their reach, leaving the bare ring a real web has.
const freeZone = 1.1;
const hubReach = 0.2;
const hubRings = 4;
// With the irregularity at 1: how far a radial and a spiral stray, as shares of their spacing, and the shares of the
// spiral's threads that are missing or sag.
const radialStray = 0.35;
const spiralStray = 0.4;
const missing = 0.03;
const sagging = 0.08;
const sagDepth = 0.14;
const weakest = 0.6;
const frameStrength = 1;
const radialStrength = 0.8;
const hubStrength = 0.5;

interface Radial {
	angle: number;
	frame: WebNode;
	reach: number;
}

function node(x: number, y: number, z: number, give: number, sway = 0): WebNode {
	return { ...vec3(x, y, z), give, sway };
}

function between(a: WebNode, b: WebNode, share: number): WebNode {
	const mix = (from: number, to: number): number => from + (to - from) * share;
	return node(mix(a.x, b.x), mix(a.y, b.y), mix(a.z, b.z), mix(a.give, b.give), mix(a.sway, b.sway));
}

function angleOf(point: WebFoot): number {
	return Math.atan2(point.y, point.z);
}

// An angle brought into 0 to a full turn.
function wrap(angle: number): number {
	return ((angle % fullTurn) + fullTurn) % fullTurn;
}

// The frame's corners, flat in the web's plane, one on each thread that holds the web up.
function frameCorners(ends: readonly WebNode[], radius: number): WebNode[] {
	const tip = ends[0];
	const low = ends[ends.length - 1];
	if (!tip || !low)
		return [];

	const length = Math.hypot(low.z - tip.z, low.y - tip.y);
	const alongZ = (low.z - tip.z) / length;
	const alongY = (low.y - tip.y) / length;
	const nearest = -(tip.z * alongZ + tip.y * alongY);
	const corner = (out: number): WebNode => {
		const along = Math.min(Math.max(nearest + out, length * (1 - longestCorner)), length * longestCorner);
		const give = 1 - Math.max(along, length - along) / length;
		return node(0, tip.y + alongY * along, tip.z + alongZ * along, give);
	};
	const held = ends.slice(1, -1).map((end) => {
		const reach = Math.hypot(end.y, end.z);
		const share = Math.min((frameReach * radius) / reach, longestCorner);
		return node(0, end.y * share, end.z * share, 1 - share);
	});
	return [corner(-openCorner * radius), ...held, corner(openCorner * radius)];
}

// Where a thread leaving the hub at an angle meets the frame.
function onFrame(corners: readonly WebNode[], angle: number): WebNode | null {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	for (const [index, corner] of corners.entries()) {
		const next = corners[(index + 1) % corners.length];
		if (!next)
			continue;

		const from = cos * corner.y - sin * corner.z;
		const to = cos * next.y - sin * next.z;
		if (from * to > 0 || from === to)
			continue;

		const meeting = between(corner, next, from / (from - to));
		if (meeting.z * cos + meeting.y * sin > 0)
			return meeting;
	}
	return null;
}

// Radials run under each of the spider's feet, with the rest spread unevenly between them.
function radialAngles(random: SeededRandom, feet: readonly WebFoot[], settings: Readonly<WebSettings>): number[] {
	const fixed = feet.map((foot) => wrap(angleOf(foot))).sort((a, b) => a - b);
	if (fixed.length === 0)
		fixed.push(random.range(0, fullTurn));

	const spacing = fullTurn / settings.radials;
	return fixed.flatMap((angle, index) => {
		const next = fixed[index + 1] ?? (fixed[0] ?? 0) + fullTurn;
		const count = Math.max(1, Math.round((next - angle) / spacing));
		const step = (next - angle) / count;
		return Array.from({ length: count }, (_, part) => {
			const stray = part === 0 ? 0 : random.range(-1, 1) * radialStray * settings.irregularity;
			return angle + (part + stray) * step;
		});
	});
}

// Spins an orb web between a site's supports. The same site, feet and settings always give the same web. Its hub is at
// the origin, and only the threads that hold it up leave its plane.
export function spinWeb(site: Readonly<WebSite>, feet: readonly WebFoot[], settings: Readonly<WebSettings>): WebThread[] {
	const random = new SeededRandom(site.seed);
	const ends = site.ends.map((end) => {
		const { x, y, z } = toWebSpace(site, end, vec3());
		return node(x, y, z, 0, end.sway);
	});
	const corners = frameCorners(ends, site.radius);
	const threads: WebThread[] = [];
	const add = (start: WebNode, end: WebNode, strength: number): void => {
		if (threads.length < webThreadLimit)
			threads.push({ start, end, strength: strength * random.range(weakest, 1) });
	};

	corners.forEach((corner, index) => {
		const end = ends[index];
		const next = corners[(index + 1) % corners.length];
		if (!end || !next)
			return;

		add(end, corner, frameStrength);
		add(corner, next, frameStrength);
	});

	const hub = node(0, 0, 0, 1);
	const radials = radialAngles(random, feet, settings).flatMap((angle): Radial[] => {
		const frame = onFrame(corners, angle);
		return frame ? [{ angle, frame, reach: Math.hypot(frame.y, frame.z) }] : [];
	});
	for (const { frame } of radials)
		add(hub, frame, radialStrength);

	const footReach = Math.max(0, ...feet.map((foot) => Math.hypot(foot.y, foot.z)));
	const inner = Math.max(footReach * freeZone, site.radius * hubReach);
	const turns = Math.max(0, Math.floor((site.radius * spiralFill - inner) / settings.spiralSpacing));
	const outerOf = ({ reach }: Radial): number => Math.max(inner, Math.min(reach * spiralFill, site.radius * spiralReach));
	const at = (radial: Radial, distance: number): WebNode => between(hub, radial.frame, distance / radial.reach);
	const wind = (rings: number, distanceAt: (radial: Radial, share: number) => number, join: (a: WebNode, b: WebNode) => void): void => {
		let previous: WebNode | null = null;
		for (let step = 0; step <= rings * radials.length; step++) {
			const radial = radials[step % radials.length];
			if (!radial)
				return;

			const next = at(radial, distanceAt(radial, step / (rings * radials.length)));
			if (previous)
				join(previous, next);
			previous = next;
		}
	};

	const hubSize = inner * 0.3;
	wind(hubRings, (_, share) => hubSize * (0.2 + 0.8 * share), (a, b) => add(a, b, hubStrength));

	// Wound inwards from the frame, so reaching the limit on threads leaves out the part nearest the spider.
	const stray = (): number => (random.range(-0.5, 0.5) * spiralStray * settings.irregularity) / Math.max(1, turns);
	wind(
		turns,
		(radial, share) => {
			const outer = outerOf(radial);
			return inner + (outer - inner) * Math.min(1, Math.max(0, 1 - share + stray()));
		},
		(a, b) => {
			const fate = random.next();
			if (fate < missing * settings.irregularity)
				return;

			if (fate > 1 - sagging * settings.irregularity) {
				const low = between(a, b, random.range(0.35, 0.65));
				low.y -= Math.hypot(a.y - b.y, a.z - b.z) * sagDepth;
				add(a, low, 1);
				add(low, b, 1);
				return;
			}

			add(a, b, 1);
		},
	);
	return threads;
}
