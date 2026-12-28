import type { DiscoverySettings } from "../config/schema";
import type { SeededRandom } from "../procedural/seededRandom";
import type { DiscoveryType } from "../types/Discovery";
import { discoveryDefinitions } from "./definitions";

export interface SelectionHistory {
	recent: readonly DiscoveryType[];
	lastShown: ReadonlyMap<DiscoveryType, number>;
	// Discoveries found so far, on this visit and earlier ones.
	found: number;
	// The bus shelter scenes found so far, and the value of `found` when the last of them was, on any visit.
	sheltersFound: ReadonlySet<DiscoveryType>;
	shelterFoundAt: number | null;
}

export interface WeightedType {
	type: DiscoveryType;
	weight: number;
}

function isShelter(type: DiscoveryType): boolean {
	return discoveryDefinitions[type].scene !== undefined;
}

// A bus shelter is a rare surprise. None comes among the visitor's first `notBefore` finds, and after one is found
// none comes for another `gap` finds. The scene marked `first` comes as their first shelter, while it is enabled, as
// its story introduces the shelters. After that each comes as a scene they have not seen until they have seen them all.
function shelterHeldBack(
	type: DiscoveryType,
	types: readonly DiscoveryType[],
	settings: DiscoverySettings,
	history: SelectionHistory,
): boolean {
	const { found, sheltersFound, shelterFoundAt } = history;
	if (found < settings.busShelter.notBefore)
		return true;
	if (shelterFoundAt !== null && found - shelterFoundAt < settings.busShelter.gap)
		return true;
	if (sheltersFound.size === 0 && !discoveryDefinitions[type].scene?.first)
		return types.some((other) => opensShelters(other, settings));
	return sheltersFound.has(type) && types.some((other) => unseenShelter(other, settings, sheltersFound));
}

function opensShelters(type: DiscoveryType, settings: DiscoverySettings): boolean {
	return discoveryDefinitions[type].scene?.first === true && settings.types[type].enabled;
}

function unseenShelter(type: DiscoveryType, settings: DiscoverySettings, sheltersFound: ReadonlySet<DiscoveryType>): boolean {
	return isShelter(type) && settings.types[type].enabled && !sheltersFound.has(type);
}

// When a bus shelter of any scene was last shown, or undefined if none has been.
function lastShelterShown(lastShown: ReadonlyMap<DiscoveryType, number>): number | undefined {
	let latest: number | undefined;
	for (const [type, shownAt] of lastShown) {
		if (isShelter(type) && (latest === undefined || shownAt > latest))
			latest = shownAt;
	}
	return latest;
}

// Configured rarity, reduced for each recent appearance. The most recent type, disabled types and types still in
// their cooldown get no weight at all, so nothing repeats immediately and rare things stay rare. Every bus shelter
// scene also waits out the shelters' shared cooldown after any of them is shown, and is held back by the visitor's
// finds (see shelterHeldBack). If that leaves nothing, the most recent type may come back at a reduced weight, once it
// has waited out the same rules, rather than leaving the pause empty.
export function weighDiscoveries(
	types: readonly DiscoveryType[],
	settings: DiscoverySettings,
	history: SelectionHistory,
	now: number,
): WeightedType[] {
	const last = history.recent[history.recent.length - 1];
	const shelterShownAt = lastShelterShown(history.lastShown);
	const sheltersCooling = shelterShownAt !== undefined && now - shelterShownAt < settings.busShelter.cooldown;
	const mayAppear = (type: DiscoveryType): boolean => {
		const { enabled, cooldown } = settings.types[type];
		const shownAt = history.lastShown.get(type);
		if (!enabled || (shownAt !== undefined && now - shownAt < cooldown))
			return false;
		return !isShelter(type) || !(sheltersCooling || shelterHeldBack(type, types, settings, history));
	};
	const weighted: WeightedType[] = [];
	for (const type of types) {
		if (type === last || !mayAppear(type))
			continue;

		const appearances = history.recent.filter((recent) => recent === type).length;
		const weight = settings.types[type].weight * Math.pow(settings.recencyPenalty, appearances);
		if (weight > 0)
			weighted.push({ type, weight });
	}

	if (weighted.length === 0 && last !== undefined && types.includes(last) && mayAppear(last))
		weighted.push({ type: last, weight: settings.types[last].weight * settings.recencyPenalty });
	return weighted;
}

// The bus shelters to place ahead of a visitor on the move, once they have gone `overdue` finds without one. Few stops
// happen to have a site for a shelter in view, so waiting for one to turn up in a pause can take hours.
export function overdueShelters(
	types: readonly DiscoveryType[],
	settings: DiscoverySettings,
	history: SelectionHistory,
	now: number,
): WeightedType[] {
	if (history.found - (history.shelterFoundAt ?? 0) < settings.busShelter.overdue)
		return [];
	return weighDiscoveries(types, settings, history, now).filter((entry) => isShelter(entry.type));
}

export function pickWeighted(entries: readonly WeightedType[], random: SeededRandom): DiscoveryType | null {
	const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
	if (total <= 0)
		return null;

	let remaining = random.next() * total;
	for (const entry of entries) {
		remaining -= entry.weight;
		if (remaining < 0)
			return entry.type;
	}
	return entries[entries.length - 1]?.type ?? null;
}
