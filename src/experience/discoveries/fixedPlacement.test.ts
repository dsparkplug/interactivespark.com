import { describe, expect, it } from "vitest";
import { flatGround } from "../../test/ground";
import { yawAlong } from "../procedural/yawAlong";
import { vec3 } from "../shared/vec3";
import { AnchorKind, type DiscoveryAnchor, DiscoveryType } from "../types/Discovery";
import { fixedAnchor } from "./fixedPlacement";

// The camera rests at the origin looking along +z, so its right is -x.
const view = vec3(0, 1.2, 0);
const forward = vec3(0, -0.3, 2);
const spot = { type: DiscoveryType.Koala, ahead: 6, side: 3 };

function anchor(kind: AnchorKind, x: number, z: number): DiscoveryAnchor {
	return { kind, x, y: 0, z, facing: 0, along: z, fromTrail: Math.abs(x) };
}

describe("fixedAnchor", () => {
	it("stands a discovery that needs only open ground at the spot, on the ground and facing the camera", () => {
		const ground = flatGround(0.4);

		const placed = fixedAnchor(spot, [AnchorKind.Roadside], view, forward, ground, []);

		expect(placed).toMatchObject({ kind: AnchorKind.Roadside, x: -3, y: 0.4, z: 6, facing: yawAlong(3, -6) });
	});

	it("takes the anchor of a kind it needs that lies nearest the spot, whatever lies nearer of other kinds", () => {
		const nearest = anchor(AnchorKind.TrunkHigh, -2, 7);
		const anchors = [anchor(AnchorKind.TrunkHigh, 4, 6), anchor(AnchorKind.Branch, -3, 6), nearest];

		const placed = fixedAnchor(spot, [AnchorKind.TrunkHigh], view, forward, flatGround(), anchors);

		expect(placed).toBe(nearest);
	});

	it("places nothing when no chunk has an anchor of a kind it needs", () => {
		const anchors = [anchor(AnchorKind.Branch, -3, 6)];

		expect(fixedAnchor(spot, [AnchorKind.Web], view, forward, flatGround(), anchors)).toBeNull();
	});
});
