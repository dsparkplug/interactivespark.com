import type { ExperienceConfig } from "../config/schema";
import { setVec3, type Vec3, vec3 } from "../shared/vec3";
import type { ForestChunk } from "../types/ForestChunk";
import { barkRadius, clearOfRocks, clearOfSpots, trunkCentreAt } from "./clearance";
import { fungusStemLift, fungusStemRoot } from "./fungusForm";
import type { GroundSurface } from "./GroundSurface";
import type { SeededRandom } from "./seededRandom";
import { stumpRadius, stumpSides } from "./stumpForm";
import type { TrailLocation } from "./TrailCurve";
import { treeFormOf, treeSink, trunkSides } from "./treeForms";
import { baseLocateWindow } from "./treeSpots";

type FungusConfig = Pick<ExperienceConfig, "ambient" | "discoveries" | "stumps">;

const fungusAngleSpread = 0.3;
const fungusGapMin = 0.005;
const fungusGapMax = 0.1;
const fungusSizeMin = 0.07;
const fungusSizeMax = 0.14;
// The highest fungi in a cluster are this share of the size of the lowest.
const fungusTopSize = 0.65;
const fungusTurnJitter = 0.6;
const fungusTiltMin = 0.05;
const fungusTiltMax = 0.6;
export const fungusLift = 0.28;
// The pool of light stands against the bark at this height above the ground, and lies this far above the ground so
// the litter does not show through it.
const fungusPoolBarkLift = 0.15;
const fungusPoolGroundLift = 0.02;
// On a stump a fungus cluster starts no higher than this share of the way up the room left above it, and its caps stand
// no higher than this share of the stump's height, below the slope of its cut.
const stumpFungusRise = 0.6;
const stumpFungusTop = 0.85;

// Wood a ghost fungus cluster grows on, a trunk or a stump. Heights are above the ground at its centre. It gives its
// centreline, and its drawn bark's distance from that, measured to the corners of its sides, at a height and direction.
interface FungusHost {
	along: number;
	ground: number;
	sides: number;
	centreAt: (height: number, out: Vec3) => Vec3;
	barkAt: (height: number, angle: number) => number;
}

// Ghost fungus grows on the foot of a few trees and on about half the stumps, which it favours in the wild. On a stump
// a cluster may start part way up the side, and stays below the cut.
export function placeFungi(random: SeededRandom, ground: GroundSurface, chunk: ForestChunk, config: FungusConfig): void {
	for (const tree of chunk.trees) {
		if (!random.chance(config.ambient.fungusShare))
			continue;

		const form = treeFormOf(tree);
		const host: FungusHost = {
			along: tree.along,
			ground: tree.y + treeSink,
			sides: trunkSides,
			centreAt: (height, out) => trunkCentreAt(tree, form, height + treeSink, out),
			barkAt: (height) => barkRadius(tree, form, height + treeSink),
		};
		placeFungusCluster(random, ground, chunk, config, host, 0, Infinity);
	}
	for (const stump of chunk.stumps) {
		if (!random.chance(config.stumps.fungusShare))
			continue;

		const host: FungusHost = {
			along: stump.along,
			ground: stump.y,
			sides: stumpSides,
			centreAt: (_, out) => setVec3(out, stump.x, stump.y, stump.z),
			barkAt: (height, angle) => stumpRadius(stump, height, angle),
		};
		const top = stump.height * stumpFungusTop;
		const base = random.range(0, Math.max(0, top - fungusLift) * stumpFungusRise);
		placeFungusCluster(random, ground, chunk, config, host, base, top);
	}
}

const hostCentre = vec3();

// The point on a host's drawn bark at a height and a direction, with its height above the host's ground as y.
function barkPoint(host: FungusHost, height: number, angle: number, out: Vec3): Vec3 {
	host.centreAt(height, hostCentre);
	const reach = host.barkAt(height, angle);
	return setVec3(out, hostCentre.x + Math.cos(angle) * reach, height, hostCentre.z + Math.sin(angle) * reach);
}

// How far out from a bark point a fungus can stand with the root of its stem still in the drawn wood, whose flat sides
// lie inside the corners that the bark is measured to.
function stemRoom(host: FungusHost, at: Vec3, size: number, rotation: number, tilt: number): number {
	const inward = (fungusStemRoot * Math.cos(tilt) - fungusStemLift * Math.sin(tilt)) * size;
	const height = at.y + (fungusStemRoot * Math.sin(tilt) + fungusStemLift * Math.cos(tilt)) * size;
	const x = at.x + Math.cos(rotation) * inward;
	const z = at.z - Math.sin(rotation) * inward;
	host.centreAt(height, hostCentre);
	const bark = host.barkAt(height, Math.atan2(z - hostCentre.z, x - hostCentre.x));
	return bark * Math.cos(Math.PI / host.sides) - Math.hypot(x - hostCentre.x, z - hostCentre.z);
}

// A tight, overlapping cluster on one side of its wood. The caps stack up the bark from `base`, no higher than `top`,
// the lower ones larger and standing further out, so the cluster leans back into the wood as it rises.
function placeFungusCluster(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	config: FungusConfig,
	host: FungusHost,
	base: number,
	top: number,
): void {
	const location: TrailLocation = { along: 0, lateral: 0 };
	const groundAt = (x: number, z: number): number =>
		ground.groundHeightAt(x, z, host.along - baseLocateWindow, host.along + baseLocateWindow, location);
	const count = random.int(config.ambient.fungusPerClusterMin, config.ambient.fungusPerClusterMax);
	const facing = random.range(0, Math.PI * 2);
	const phase = random.range(0, Math.PI * 2);
	const rise = Math.min(fungusLift, top - base);
	const before = chunk.fungi.length;
	const at = vec3();
	for (let i = 0; i < count; i++) {
		const tier = (i + random.next()) / count;
		const angle = facing + random.range(-fungusAngleSpread, fungusAngleSpread);
		const lift = base + tier * rise;
		const gap = random.range(fungusGapMin, fungusGapMax) * (1 - tier) * (1 - tier);
		const size = random.range(fungusSizeMin, fungusSizeMax) * (1 - (1 - fungusTopSize) * tier);
		const rotation = -angle + random.range(-fungusTurnJitter, fungusTurnJitter);
		const tilt = random.range(fungusTiltMin, fungusTiltMax);
		const tint = random.next();
		// A cap stands its lift above the ground beneath it, which on a slope is not the ground at the host's centre.
		const floor = groundAt(barkPoint(host, lift, angle, at).x, at.z);
		const height = Math.min(floor - host.ground + lift, top);
		if (host.ground + height < floor)
			continue;

		barkPoint(host, height, angle, at);
		const out = Math.max(0, Math.min(gap, stemRoom(host, at, size, rotation, tilt)));
		const x = at.x + Math.cos(angle) * out;
		const z = at.z + Math.sin(angle) * out;
		if (!clearOfRocks(chunk.rocks, x, z, 0) || !clearOfSpots(chunk.anchors, x, z, size, config.discoveries.bodyClearance))
			continue;

		chunk.fungi.push({ x, y: host.ground + height, z, size, rotation, tilt, tint, phase });
	}
	if (chunk.fungi.length === before)
		return;

	barkPoint(host, fungusPoolBarkLift, facing, at);
	const y = groundAt(at.x, at.z) + fungusPoolGroundLift;
	chunk.fungusPools.push({ x: at.x, y, z: at.z, rotation: -facing, radius: config.ambient.fungusPoolRadius, phase });
}
