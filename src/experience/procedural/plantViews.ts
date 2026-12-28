import type { DiscoveryAnchor } from "../types/Discovery";
import type { ForestChunk } from "../types/ForestChunk";
import type { PlantColumn, PlantSite } from "../types/Plants";
import { type Eye, type View, viewsOf } from "./discoveryViews";

// How far a point on the ground is from the middle line of a view, less half the view's width there, and how far along
// the view it is, from 0 at the eyes to 1 at the target.
interface Offset {
	outside: number;
	along: number;
}

const offset: Offset = { outside: 0, along: 0 };

// The width is the widest the view gets within a distance of the point, so a wide thing beside a widening view counts.
function offsetFrom({ from, to }: Readonly<View>, x: number, z: number, reach: number): Offset {
	const dx = to.x - from.x;
	const dz = to.z - from.z;
	const lengthSquared = dx * dx + dz * dz || 1;
	const along = Math.min(1, Math.max(0, ((x - from.x) * dx + (z - from.z) * dz) / lengthSquared));
	const awayX = x - from.x - dx * along;
	const awayZ = z - from.z - dz * along;
	const widening = to.halfWidth - from.halfWidth;
	const extra = Math.abs(widening) * reach / Math.sqrt(lengthSquared);
	offset.outside = Math.sqrt(awayX * awayX + awayZ * awayZ) - (from.halfWidth + widening * along + extra);
	offset.along = along;
	return offset;
}

function columnInView(view: Readonly<View>, { x, z, radius, low, high }: Readonly<PlantColumn>): boolean {
	const { outside, along } = offsetFrom(view, x, z, radius);
	if (outside >= radius)
		return false;

	const { from, to } = view;
	const length = Math.hypot(to.x - from.x, to.z - from.z) || 1;
	const near = Math.max(0, along - radius / length);
	const far = Math.min(1, along + radius / length);
	const bottom = from.low + (to.low - from.low) * (to.low < from.low ? far : near);
	const top = from.high + (to.high - from.high) * (to.high > from.high ? far : near);
	return low < top && high > bottom;
}

function siteInView(view: Readonly<View>, site: Readonly<PlantSite>): boolean {
	return offsetFrom(view, site.x, site.z, site.reach).outside < site.reach
		&& site.columns.some((column) => columnInView(view, column));
}

// Whether no plant is in the way of a target at a spot, from any of the eyes that could be looking at it. Plants that
// the quality level leaves out count too, so a change of level never puts one in the way.
export function clearOfPlants(
	chunks: readonly Pick<ForestChunk, "plants">[],
	target: Readonly<PlantColumn>,
	spot: Readonly<Pick<DiscoveryAnchor, "kind" | "x" | "z">>,
	eyes: readonly Eye[],
): boolean {
	for (const view of viewsOf(target, spot, eyes)) {
		for (const chunk of chunks) {
			for (const site of chunk.plants.sites) {
				if (siteInView(view, site))
					return false;
			}
		}
	}
	return true;
}
