import { setVec3, vec3 } from "../shared/vec3";
import { AnchorKind } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import type { PlantColumn, PlantSpecies } from "../types/Plants";
import { clearInTrees, clearOfRocks, clearOfStub, clearOfStump, type TreeSeat } from "./clearance";
import { habits, type Obstacle, type PlantBed, type PlantsSettings } from "./plantBed";
import type { GrownPlant } from "./plantForms";
import { rockBulk } from "./rockForms";
import { windingReach } from "./TrailCurve";

const onGround: TreeSeat = { kind: AnchorKind.Ground };
const columnCentre = vec3();

export function distanceFromTrail(bed: PlantBed, x: number, z: number, along: number): number {
	return bed.ground.trail.distanceTo(x, z, along - windingReach, along + windingReach);
}

function clearOfTrail(bed: PlantBed, column: Readonly<PlantColumn>, groundY: number, along: number, grassLike: boolean): boolean {
	const { trailClearance, sparkClearance } = bed.settings;
	const clearance = !grassLike && column.high > groundY + bed.sparkFloor ? sparkClearance : trailClearance;
	return distanceFromTrail(bed, column.x, column.z, along) >= column.radius + clearance;
}

// Whether part of a plant keeps out of every trunk, branch, stub, rock and stump, apart from the one it climbs.
function clearOfObstacles(bed: PlantBed, column: Readonly<PlantColumn>, climbed: Obstacle | null): boolean {
	const { x, z, radius, low, high } = column;
	const centre = setVec3(columnCentre, x, (low + high) / 2, z);
	const sphere = Math.max(radius, (high - low) / 2);
	const { near } = bed;
	return clearInTrees(near, centre, sphere, onGround)
		&& near.perches.every((perch) => clearOfStub(perch, centre, sphere))
		&& clearOfRocks(near.rocks.filter((rock) => rock !== climbed && low < rock.y + rock.size * rockBulk), x, z, radius)
		&& near.stumps.every((stump) => stump === climbed || clearOfStump(stump, x, z, radius, low));
}

// Whether every part of a grown plant keeps out of the grid's rooms, the trail and the spark's way, and everything in
// the forest apart from what it climbs.
export function fits(
	bed: PlantBed,
	species: PlantSpecies,
	plant: Readonly<GrownPlant>,
	groundY: number,
	along: number,
	climbed: Obstacle | null,
): boolean {
	const { grassLike } = habits[species];
	bed.checks += plant.columns.length;
	return plant.columns.every((column) => bed.grid.isClear(column))
		&& plant.columns.every((column) => clearOfTrail(bed, column, groundY, along, grassLike))
		&& plant.columns.every((column) => clearOfObstacles(bed, column, climbed));
}

// Whether a tuft of grass stands between a low plant and the nearest part of the trail. A tuft hides the plant when it
// is tall enough, near enough in front of it, and its thick middle is in the way.
export function isBehindTuft(
	tufts: ForestChunk["plantTufts"],
	plant: Readonly<{ x: number; z: number; height: number; foot: number }>,
	trail: Readonly<{ x: number; z: number }>,
	{ hidingHeight, hidingReach, tuftMiddle }: Readonly<Pick<PlantsSettings, "hidingHeight" | "hidingReach" | "tuftMiddle">>,
): boolean {
	const away = Math.hypot(trail.x - plant.x, trail.z - plant.z) || 1;
	const towardsX = (trail.x - plant.x) / away;
	const towardsZ = (trail.z - plant.z) / away;
	return tufts.some((tuft) => {
		const x = tuft.x - plant.x;
		const z = tuft.z - plant.z;
		const inFront = x * towardsX + z * towardsZ;
		const aside = Math.abs(x * towardsZ - z * towardsX);
		return tuft.height >= plant.height * hidingHeight
			&& inFront > 0
			&& inFront < hidingReach
			&& aside < tuft.height * tuftMiddle + plant.foot;
	});
}
