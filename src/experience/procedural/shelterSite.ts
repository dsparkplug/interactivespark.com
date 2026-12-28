import { shelterHeight, shelterRadius } from "../discoveries/shelterLayout";
import { setVec3, vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import { clearInTrees, clearOfTrailFeatures, standsClear, type TreeSeat } from "./clearance";
import type { GroundSurface } from "./GroundSurface";
import type { SeededRandom } from "./seededRandom";
import { type TrailLocation, type TrailSample, windingReach } from "./TrailCurve";
import { yawAlong } from "./yawAlong";

export interface ShelterSiteSettings {
	attempts: number;
	trailNear: number;
	trailFar: number;
	margin: number;
	maxFall: number;
}

const rimPoints = 8;
// Spheres stacked up the shelter's axis that together hold the whole cylinder, for the trunks and branches above the
// ground that a circle on the ground cannot see.
const sphereStep = 0.7;
const sphereRadius = Math.hypot(shelterRadius, sphereStep / 2);
const sphereHeights = Array.from({ length: Math.ceil(shelterHeight / sphereStep) }, (_, index) => (index + 0.5) * sphereStep);

const onGround: TreeSeat = { kind: AnchorKind.Roadside };
const centre = vec3();
const location: TrailLocation = { along: 0, lateral: 0 };

// Whether a shelter standing there keeps clear of every trunk, branch, stub, rock, stump and trail feature in the chunks.
export function shelterStandsClear(chunks: readonly ForestChunk[], x: number, y: number, z: number, margin: number): boolean {
	const radius = shelterRadius + margin;
	if (!chunks.every((chunk) => standsClear(chunk, x, z, radius) && clearOfTrailFeatures(chunk, x, z, radius)))
		return false;

	return sphereHeights.every((height) => {
		setVec3(centre, x, y + height, z);
		return chunks.every((chunk) => clearInTrees(chunk, centre, sphereRadius + margin, onGround));
	});
}

// How far the ground round the shelter's wall rises or falls from the ground at its centre.
function groundFall(ground: GroundSurface, x: number, y: number, z: number, along: number): number {
	let fall = 0;
	for (let point = 0; point < rimPoints; point++) {
		const angle = (point / rimPoints) * Math.PI * 2;
		const rimX = x + Math.cos(angle) * shelterRadius;
		const rimZ = z + Math.sin(angle) * shelterRadius;
		const height = ground.groundHeightAt(rimX, rimZ, along - windingReach, along + windingReach, location);
		fall = Math.max(fall, Math.abs(height - y));
	}
	return fall;
}

// A spot beside the trail where a bus shelter could stand facing it, on nearly level ground clear of everything in the
// chunk. Whatever stands in the chunks beside it is checked when a shelter is placed, when they are all known. Plants
// keep out of the spot whether or not a shelter ever stands there, so a chunk has one at most.
export function findShelterSite(
	random: SeededRandom,
	ground: GroundSurface,
	chunk: ForestChunk,
	settings: Readonly<ShelterSiteSettings>,
	sample: TrailSample,
): DiscoveryAnchor | null {
	const trail = ground.trail;
	for (let attempt = 0; attempt < settings.attempts; attempt++) {
		const along = random.range(chunk.start, chunk.end);
		const side = random.chance(0.5) ? 1 : -1;
		const front = random.range(settings.trailNear, settings.trailFar);
		const fromTrail = front + shelterRadius;
		const { x, z } = trail.pointAt(along, fromTrail * side, sample);
		if (trail.distanceTo(x, z, along - windingReach, along + windingReach) < settings.trailNear + shelterRadius)
			continue;

		const y = ground.heightAtTrail(along, fromTrail * side);
		if (!shelterStandsClear([chunk], x, y, z, settings.margin) || groundFall(ground, x, y, z, along) > settings.maxFall)
			continue;

		trail.sample(along, sample);
		const facing = yawAlong(sample.x - x, sample.z - z);
		return { kind: AnchorKind.Roadside, x, y, z, facing, along, fromTrail };
	}
	return null;
}
