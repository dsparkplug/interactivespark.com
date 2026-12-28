import { it } from "vitest";
import { defaultConfig, withConfig } from "../../test/configs";
import { frame, runFrames } from "../../test/frames";
import { pointAway, steerOnTrack } from "../../test/guideSpark";
import { discoveryDefinitions } from "../discoveries/definitions";
import type { PlacementContext } from "../discoveries/placement";
import { SeededRandom } from "../procedural/seededRandom";
import { type DiscoveryAnchor, DiscoveryOrigin, DiscoveryType } from "../types/Discovery";
import type { PlacementObserver } from "./DiscoveryDirector";
import { Simulation } from "./Simulation";

// A measurement, not a check: it plays many forests with a visitor who travels and pauses, and prints how often each
// discovery type is picked, finds room, is placed and is revealed. It runs only when asked, as it takes minutes:
//   DISCOVERY_RATE_SEEDS=40 bunx vitest run src/experience/simulation/discoveryRates.test.ts --silent=false
// DISCOVERY_RATE_CONFIG takes JSON overrides of the defaults, to compare a change.

interface Tally {
	picked: number;
	noRoom: number;
	placed: number;
	revealed: number;
}

interface Funnel {
	picks: number;
	inTurn: Map<string, number>;
	alone: Map<string, number>;
}

const seeds = Number(import.meta.env.DISCOVERY_RATE_SEEDS ?? 0);
const overrides = import.meta.env.DISCOVERY_RATE_CONFIG === undefined ? null : String(import.meta.env.DISCOVERY_RATE_CONFIG);
const config = overrides === null ? defaultConfig : withConfig(JSON.parse(overrides));
const cycles = 15;
const funnelTypes = [DiscoveryType.GardenOrbWeaver, DiscoveryType.Music, DiscoveryType.Wombat];
const measureTimeout = 3_600_000;

function emptyTally(): Tally {
	return { picked: 0, noRoom: 0, placed: 0, revealed: 0 };
}

function add(counts: Map<string, number>, key: string): void {
	counts.set(key, (counts.get(key) ?? 0) + 1);
}

// How many of the anchors of its kind pass each placement rule in turn, and each rule alone, so the rule that leaves
// nothing shows.
function measureFunnel(funnel: Funnel, type: DiscoveryType, anchors: readonly DiscoveryAnchor[], context: PlacementContext): void {
	const rules = discoveryDefinitions[type].rules;
	const labels = rules.map((rule, index) => `${index} ${rule.name || "anchor kind, depth band or trail"}`);
	funnel.picks++;
	for (const anchor of anchors) {
		if (!rules[0]?.(anchor, context))
			continue;

		const passed = rules.map((rule) => rule(anchor, context));
		passed.forEach((pass, index) => {
			if (pass)
				add(funnel.alone, labels[index] ?? "");
		});
		const failed = passed.indexOf(false);
		labels.slice(0, failed === -1 ? labels.length : failed).forEach((label) => add(funnel.inTurn, label));
	}
}

it.runIf(seeds > 0)("reports how often each discovery type is picked, finds room, is placed and is revealed", { timeout: measureTimeout }, () => {
	const tallies = new Map<string, Tally>();
	const funnels = new Map<DiscoveryType, Funnel>();
	const attempts = { [DiscoveryOrigin.Pause]: emptyTally(), [DiscoveryOrigin.Travel]: emptyTally() };
	const tally = (key: string): Tally => {
		const entry = tallies.get(key) ?? emptyTally();
		tallies.set(key, entry);
		return entry;
	};
	const observer: PlacementObserver = {
		tried: (type, origin, anchor, anchors, context) => {
			const entry = tally(`${type} ${origin}`);
			entry.picked++;
			if (!anchor)
				entry.noRoom++;
			if (origin === DiscoveryOrigin.Pause && funnelTypes.includes(type)) {
				const funnel = funnels.get(type) ?? { picks: 0, inTurn: new Map<string, number>(), alone: new Map<string, number>() };
				funnels.set(type, funnel);
				measureFunnel(funnel, type, anchors, context);
			}
		},
		attempted: (origin, placed) => {
			attempts[origin].picked++;
			if (placed)
				attempts[origin].placed++;
		},
	};
	let pauses = 0;
	let seconds = 0;
	let found = 0;

	for (let seed = 1; seed <= seeds; seed++) {
		const simulation = new Simulation(seed, () => config);
		simulation.discoveries.observer = observer;
		const timing = new SeededRandom(seed);
		let lastId = 0;
		const watch = (): void => {
			const revealed = simulation.discoveries.consumeReveal();
			if (revealed)
				tally(revealed).revealed++;
			const active = simulation.discoveries.active;
			if (active && active.id !== lastId) {
				lastId = active.id;
				tally(`${active.type} ${active.origin}`).placed++;
			}
		};
		for (let cycle = 0; cycle < cycles; cycle++) {
			const travel = timing.range(5, 15);
			const pause = timing.range(3, 7);
			runFrames(travel, () => {
				steerOnTrack(simulation);
				simulation.tick(frame);
				watch();
			});
			pointAway(simulation, pause, watch);
			pauses++;
			seconds += travel + pause;
		}
		found += simulation.discoveries.found;
	}

	const pad = (value: number | undefined, width = 5): string => String(value ?? 0).padStart(width);
	const share = (value: number, total: number): string => `${((100 * value) / Math.max(1, total)).toFixed(1)}%`.padStart(6);
	const rows = Object.values(DiscoveryType).map((type) => {
		const pause = tallies.get(`${type} ${DiscoveryOrigin.Pause}`);
		const travel = tallies.get(`${type} ${DiscoveryOrigin.Travel}`);
		const revealed = tallies.get(type)?.revealed ?? 0;
		return `${type.padEnd(20)} pause: picked ${pad(pause?.picked)}, no room ${pad(pause?.noRoom)}, placed ${pad(pause?.placed, 4)}`
			+ ` | cue: picked ${pad(travel?.picked)}, no room ${pad(travel?.noRoom)}, placed ${pad(travel?.placed, 4)}`
			+ ` | revealed ${pad(revealed, 4)} ${share(revealed, found)}`;
	});
	const funnelRows = [...funnels.entries()].flatMap(([type, funnel]) => [
		`${type}: anchors of its kind per pause pick passing each rule in turn, and each rule alone`,
		...[...funnel.alone.keys()].sort().map((label) => {
			const inTurn = ((funnel.inTurn.get(label) ?? 0) / funnel.picks).toFixed(2);
			const alone = ((funnel.alone.get(label) ?? 0) / funnel.picks).toFixed(2);
			return `    ${label.padEnd(36)} in turn ${inTurn.padStart(7)}   alone ${alone.padStart(7)}`;
		}),
	]);
	const { pause, travel } = attempts;
	// The report is the output of this measurement.
	// eslint-disable-next-line no-console
	console.info([
		`${seeds} forests of ${cycles} travels and pauses, ${pauses} pauses, ${Math.round(seconds / 60)} min of play, ${found} found`,
		`pause attempts ${pause.picked}, placed ${pause.placed}; cue attempts ${travel.picked}, placed ${travel.placed}`,
		...rows,
		...funnelRows,
	].join("\n"));
});
