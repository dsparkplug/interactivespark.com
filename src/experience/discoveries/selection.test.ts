import { describe, expect, it } from "vitest";
import { defaultConfig } from "../../test/configs";
import { deepMerge } from "../config/deepMerge";
import { SeededRandom } from "../procedural/seededRandom";
import { DiscoveryType } from "../types/Discovery";
import { overdueShelters, pickWeighted, type SelectionHistory, weighDiscoveries } from "./selection";

const config = defaultConfig;
const allTypes = Object.values(DiscoveryType);
const shelters = [DiscoveryType.ShadowPassenger, DiscoveryType.BogongMoths, DiscoveryType.BurningAirman, DiscoveryType.Yowie];

function history(found: Partial<SelectionHistory> = {}): SelectionHistory {
	return { recent: [], lastShown: new Map(), found: 0, sheltersFound: new Set(), shelterFoundAt: null, ...found };
}

function offered(found: Partial<SelectionHistory>, now = 0): DiscoveryType[] {
	return weighDiscoveries(allTypes, config.discoveries, history(found), now).map((entry) => entry.type);
}

describe("weighDiscoveries", () => {
	const settings = config.discoveries;
	const { notBefore, gap } = settings.busShelter;

	it("gives every enabled type its configured weight once the visitor has found enough to meet them all", () => {
		const metAll = history({ found: 99, sheltersFound: new Set(shelters), shelterFoundAt: 1 });

		const weighted = weighDiscoveries(allTypes, settings, metAll, 0);

		expect(weighted).toHaveLength(allTypes.length);
		expect(weighted.find((entry) => entry.type === DiscoveryType.Kangaroo)?.weight).toBe(settings.types.kangaroo.weight);
	});

	it("never offers the type that appeared last", () => {
		expect(offered({ recent: [DiscoveryType.Possum] })).not.toContain(DiscoveryType.Possum);
	});

	it("reduces the weight of recently seen types and excludes those still cooling down", () => {
		const recent = [DiscoveryType.Kangaroo, DiscoveryType.Goanna];
		const lastShown = new Map([[DiscoveryType.Koala, 1]]);

		const weighted = weighDiscoveries(allTypes, settings, history({ recent, lastShown }), 2);

		const kangaroo = weighted.find((entry) => entry.type === DiscoveryType.Kangaroo);
		expect(kangaroo?.weight).toBeCloseTo(settings.types.kangaroo.weight * settings.recencyPenalty);
		expect(weighted.map((entry) => entry.type)).not.toContain(DiscoveryType.Koala);
	});

	it("lets the most recent type return when nothing else is eligible, at a reduced weight", () => {
		const weighted = weighDiscoveries([DiscoveryType.Kangaroo], settings, history({ recent: [DiscoveryType.Kangaroo] }), 0);

		expect(weighted).toEqual([{ type: DiscoveryType.Kangaroo, weight: settings.types.kangaroo.weight * settings.recencyPenalty }]);
	});

	it("keeps the most recent type back until its own cooldown has passed, even when nothing else is eligible", () => {
		const { cooldown } = settings.types.tent;
		const shown = history({ recent: [DiscoveryType.Tent], lastShown: new Map([[DiscoveryType.Tent, 100]]) });

		const cooling = weighDiscoveries([DiscoveryType.Tent], settings, shown, 100 + cooldown - 1);
		const after = weighDiscoveries([DiscoveryType.Tent], settings, shown, 100 + cooldown);

		expect(cooling).toEqual([]);
		expect(after.map((entry) => entry.type)).toEqual([DiscoveryType.Tent]);
	});

	it("never brings a bus shelter straight back while the shelters' shared cooldown or the gap in finds holds it", () => {
		const only = [DiscoveryType.ShadowPassenger];
		const shown = { recent: only, lastShown: new Map([[DiscoveryType.ShadowPassenger, 100]]), found: notBefore };
		const waited = 100 + settings.busShelter.cooldown;

		const cooling = weighDiscoveries(only, settings, history(shown), waited - 1);
		const heldBack = weighDiscoveries(only, settings, history({ ...shown, sheltersFound: new Set(only), shelterFoundAt: notBefore }), waited);
		const free = weighDiscoveries(only, settings, history(shown), waited);

		expect(cooling).toEqual([]);
		expect(heldBack).toEqual([]);
		expect(free.map((entry) => entry.type)).toEqual(only);
	});

	it("skips disabled types", () => {
		const disabled = deepMerge(settings, { types: { tent: { enabled: false } } });

		const weighted = weighDiscoveries(allTypes, disabled as typeof settings, history(), 0);

		expect(weighted.map((entry) => entry.type)).not.toContain(DiscoveryType.Tent);
	});

	it("offers no bus shelter among the visitor's first notBefore finds, and then the shadow passenger first", () => {
		const early = offered({ found: notBefore - 1 });
		const later = offered({ found: notBefore });

		expect(early.filter((type) => shelters.includes(type))).toEqual([]);
		expect(later.filter((type) => shelters.includes(type))).toEqual([DiscoveryType.ShadowPassenger]);
	});

	it("lets any scene come first while the shadow passenger is turned off", () => {
		const withoutPassenger = deepMerge(settings, { types: { shadowPassenger: { enabled: false } } }) as typeof settings;

		const weighted = weighDiscoveries(allTypes, withoutPassenger, history({ found: notBefore }), 0);

		expect(weighted.map((entry) => entry.type).filter((type) => shelters.includes(type))).toEqual(shelters.slice(1));
	});

	it("offers no bus shelter for gap finds after one is found, then only the scenes not yet seen", () => {
		const seen = new Set([DiscoveryType.ShadowPassenger]);

		const waiting = offered({ found: notBefore + gap - 1, sheltersFound: seen, shelterFoundAt: notBefore });
		const after = offered({ found: notBefore + gap, sheltersFound: seen, shelterFoundAt: notBefore });

		expect(waiting.filter((type) => shelters.includes(type))).toEqual([]);
		expect(after.filter((type) => shelters.includes(type))).toEqual(shelters.filter((type) => type !== DiscoveryType.ShadowPassenger));
	});

	it("offers every scene again once the visitor has seen them all", () => {
		const types = offered({ found: 200, sheltersFound: new Set(shelters), shelterFoundAt: 100 });

		expect(shelters.every((type) => types.includes(type))).toBe(true);
	});

	it("holds back every bus shelter scene while the shelters' shared cooldown runs after any of them is shown", () => {
		const lastShown = new Map([[DiscoveryType.ShadowPassenger, 10]]);

		const cooling = offered({ recent: [DiscoveryType.Kangaroo], lastShown, found: notBefore }, 10 + settings.busShelter.cooldown - 1);
		const after = offered({ recent: [DiscoveryType.Kangaroo], lastShown, found: notBefore }, 10 + settings.busShelter.cooldown);

		expect(cooling).not.toContain(DiscoveryType.ShadowPassenger);
		expect(cooling).toContain(DiscoveryType.Koala);
		expect(after).toContain(DiscoveryType.ShadowPassenger);
	});
});

describe("overdueShelters", () => {
	const settings = config.discoveries;
	const { overdue, cooldown } = settings.busShelter;

	function due(found: Partial<SelectionHistory>, now = 0): DiscoveryType[] {
		return overdueShelters(allTypes, settings, history(found), now).map((entry) => entry.type);
	}

	it("offers none until the visitor has gone overdue finds without a bus shelter", () => {
		expect(due({ found: overdue - 1 })).toEqual([]);
		expect(due({ found: overdue })).toEqual([DiscoveryType.ShadowPassenger]);
	});

	it("counts the finds since the last bus shelter once one has been found", () => {
		const past = { sheltersFound: new Set([DiscoveryType.ShadowPassenger]), shelterFoundAt: 50 };

		expect(due({ ...past, found: 50 + overdue - 1 })).toEqual([]);
		expect(due({ ...past, found: 50 + overdue })).toEqual(shelters.slice(1));
	});

	it("offers none while the shelters' shared cooldown runs after one the visitor passed by", () => {
		const past = { found: overdue, recent: [DiscoveryType.ShadowPassenger], lastShown: new Map([[DiscoveryType.ShadowPassenger, 10]]) };

		expect(due(past, 10 + cooldown - 1)).toEqual([]);
	});
});

describe("pickWeighted", () => {
	it("picks types in proportion to their weights", () => {
		const random = new SeededRandom(3);
		const counts = new Map<DiscoveryType, number>();

		for (let i = 0; i < 20000; i++) {
			const type = pickWeighted([{ type: DiscoveryType.Kangaroo, weight: 3 }, { type: DiscoveryType.Tent, weight: 1 }], random);
			if (type)
				counts.set(type, (counts.get(type) ?? 0) + 1);
		}

		expect((counts.get(DiscoveryType.Kangaroo) ?? 0) / 20000).toBeCloseTo(0.75, 1);
	});

	it("returns nothing when there is nothing to pick", () => {
		expect(pickWeighted([], new SeededRandom(1))).toBeNull();
	});
});
