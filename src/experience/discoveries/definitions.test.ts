import { describe, expect, it } from "vitest";
import { DiscoveryType, shelterTypes } from "../types/Discovery";
import { discoveryDefinitions } from "./definitions";
import { campfireHasRoom, campfireNotBehindPlants, hasRoom, notBehindPlants, type PlacementRule } from "./placement";

const roomRules: readonly PlacementRule[] = [hasRoom, campfireHasRoom];
const plantRules: readonly PlacementRule[] = [notBehindPlants, campfireNotBehindPlants];

// The room checks cost more than the rest, and the checks for plants in the way cost the most.
function costOf(rule: PlacementRule): number {
	if (plantRules.includes(rule))
		return 2;
	return roomRules.includes(rule) ? 1 : 0;
}

describe("discoveryDefinitions", () => {
	it.each(Object.values(DiscoveryType))("runs the %s's placement rules from the cheapest to the costliest", (type) => {
		const { rules, cueRules } = discoveryDefinitions[type];

		for (const list of [rules, cueRules]) {
			const costs = list.map(costOf);
			expect(costs).toEqual([...costs].sort((a, b) => a - b));
		}
	});

	it.each(Object.values(DiscoveryType))("lists the %s among the shelter types exactly when it plays a scene in a shelter", (type) => {
		expect(shelterTypes.has(type)).toBe(discoveryDefinitions[type].scene !== undefined);
	});
});
