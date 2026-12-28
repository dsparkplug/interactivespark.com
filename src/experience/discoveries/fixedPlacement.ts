import type { HeightField } from "../procedural/HeightField";
import { yawAlong } from "../procedural/yawAlong";
import type { Vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor } from "../types/Discovery";
import type { FixedPlacement } from "../types/FixedPlacement";

const standsAnywhere: ReadonlySet<AnchorKind> = new Set([AnchorKind.Ground, AnchorKind.Clearing, AnchorKind.Roadside]);

// Where a fixed placement puts its discovery, ignoring every placement rule. One that stands on open ground stands at
// the spot itself, facing the camera. One that needs a trunk, a branch or a web takes the nearest of those to the spot,
// or none if no chunk has one.
export function fixedAnchor(
	fixed: Readonly<FixedPlacement>,
	kinds: readonly AnchorKind[],
	view: Readonly<Vec3>,
	forward: Readonly<Vec3>,
	ground: HeightField,
	anchors: readonly DiscoveryAnchor[],
): DiscoveryAnchor | null {
	const length = Math.hypot(forward.x, forward.z) || 1;
	const ahead = { x: forward.x / length, z: forward.z / length };
	const x = view.x + ahead.x * fixed.ahead - ahead.z * fixed.side;
	const z = view.z + ahead.z * fixed.ahead + ahead.x * fixed.side;
	const kind = kinds.find((entry) => standsAnywhere.has(entry));
	if (kind)
		return { kind, x, y: ground.heightAt(x, z), z, facing: yawAlong(view.x - x, view.z - z), along: 0, fromTrail: 0 };

	let nearest: DiscoveryAnchor | null = null;
	let nearestDistance = Number.POSITIVE_INFINITY;
	for (const anchor of anchors) {
		const distance = Math.hypot(anchor.x - x, anchor.z - z);
		if (kinds.includes(anchor.kind) && distance < nearestDistance) {
			nearest = anchor;
			nearestDistance = distance;
		}
	}
	return nearest;
}
