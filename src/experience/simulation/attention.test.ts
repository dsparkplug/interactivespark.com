import { describe, expect, it } from "vitest";
import { cueingConfig, eagerConfig, withConfig } from "../../test/configs";
import { typesOn } from "../../test/discoveryTypes";
import { frame, runSimulation, runUntil } from "../../test/frames";
import { holdOnTrack, pointAway, steerOnTrack, travelThenPause } from "../../test/guideSpark";
import { firstSeedThat } from "../../test/seeds";
import { stageDiscovery } from "../../test/stageDiscovery";
import { slowTestTimeout } from "../../test/timeouts";
import type { ExperienceConfig } from "../config/schema";
import { bodyCentre, bodyRadius, distanceToBody } from "../discoveries/reach";
import { type ActiveDiscovery, AnchorKind, DiscoveryOrigin, DiscoveryPhase, DiscoveryType, isRevealed } from "../types/Discovery";
import type { ScreenPoint } from "../types/ScreenPoint";
import { Simulation } from "./Simulation";

// Travels a little, then pauses until the director's discovery is lit, on the first seed whose pause reveals one.
function revealDiscovery(
	config: () => ExperienceConfig = () => eagerConfig,
	accept: (simulation: Simulation) => boolean = () => true,
): Simulation {
	return firstSeedThat((seed) => {
		const simulation = new Simulation(seed, config);
		simulation.setViewport(16 / 9, config().travel.fov);
		travelThenPause(simulation, 4, 6);
		return activeRevealed(simulation) && accept(simulation) ? simulation : null;
	});
}

function discoveryOnScreen(simulation: Simulation): ScreenPoint {
	const active = simulation.discoveries.active;
	const screen: ScreenPoint = { x: 0, y: 0 };
	if (!active || !simulation.rig.project(active.x, active.y + bodyCentre * active.scale, active.z, simulation.viewport, screen))
		throw new Error("Expected an active discovery in front of the camera.");
	return screen;
}

function activeRevealed(simulation: Simulation): boolean {
	const active = simulation.discoveries.active;
	return active !== null && isRevealed(active);
}

function offCentreOnScreen(simulation: Simulation): number {
	const screen = discoveryOnScreen(simulation);
	return Math.max(Math.abs(screen.x), Math.abs(screen.y));
}

// Moves the revealed discovery onto the ground just beside the trail ahead, where it appears close to the track.
function moveBesideTrack(simulation: Simulation, ahead: number, aside: number): Readonly<ActiveDiscovery> {
	const sample = { x: 0, z: 0, heading: 0 };
	simulation.trailCurve.sample(simulation.travel.distance + ahead, sample);
	const x = sample.x + Math.cos(sample.heading) * aside;
	const z = sample.z + Math.sin(sample.heading) * aside;
	return stageDiscovery(simulation.discoveries, { x, y: simulation.ground.heightAt(x, z), z });
}

// Holds the pointer on the discovery, circling it slightly so the pointer never counts as resting. Once the
// discovery has left, the pointer stays where it last saw it.
function pointAtDiscovery(simulation: Simulation, seconds: number): void {
	let target = discoveryOnScreen(simulation);
	runSimulation(simulation, seconds, () => {
		if (simulation.discoveries.active)
			target = discoveryOnScreen(simulation);
		const phase = simulation.clock.elapsed * 6;
		simulation.pointer.setPosition(target.x + 0.02 * Math.sin(phase), target.y + 0.02 * Math.cos(phase));
	});
}

describe("near-track attention", () => {
	it("holds travel to a slow glide while the pointer rests on a discovery beside the track", () => {
		const simulation = revealDiscovery();
		moveBesideTrack(simulation, 9, 2.5);
		const discovery = simulation.discoveries.active;
		const { approachSpeed, maxSpeed } = eagerConfig.travel;

		pointAtDiscovery(simulation, 0.5);
		const travelled = simulation.travel.distance;
		pointAtDiscovery(simulation, 2);

		expect(simulation.track.onTrack).toBeGreaterThan(eagerConfig.movement.moveFactor);
		expect(simulation.attention.investigating).toBe(true);
		expect(simulation.movement.isMoving).toBe(false);
		expect(simulation.travel.distance - travelled).toBeGreaterThan(0.2);
		expect(simulation.travel.distance - travelled).toBeLessThan(approachSpeed * maxSpeed * 2 * 1.1);
		expect(simulation.discoveries.active?.id).toBe(discovery?.id);
	});

	it("dismisses a revealed discovery and travels on once the pointer goes back down the track", () => {
		const simulation = revealDiscovery();
		moveBesideTrack(simulation, 9, 2.5);
		const discovery = simulation.discoveries.active;
		pointAtDiscovery(simulation, 1);
		const travelled = simulation.travel.distance;

		holdOnTrack(simulation, 0.5);
		const investigating = simulation.attention.investigating;
		holdOnTrack(simulation, 3);
		const active = simulation.discoveries.active;

		expect(discovery !== null && isRevealed(discovery)).toBe(true);
		expect(investigating).toBe(false);
		expect(simulation.travel.distance - travelled).toBeGreaterThan(1);
		expect(active?.id !== discovery?.id || active?.phase === DiscoveryPhase.Leaving).toBe(true);
	});

	it("lets the visitor reach for a discovery revealed while the pointer rests over the trail", () => {
		// A finger lifted to stop leaves the guide resting over the trail ahead, where the pause reveals the discovery.
		const simulation = new Simulation(4, () => eagerConfig);
		simulation.setViewport(16 / 9, eagerConfig.travel.fov);
		holdOnTrack(simulation, 4);
		runSimulation(simulation, 8);
		const discovery = simulation.discoveries.active;
		const restingOnTrack = simulation.track.onTrack;

		pointAtDiscovery(simulation, 2);

		expect(restingOnTrack).toBeGreaterThan(eagerConfig.movement.moveFactor);
		expect(discovery !== null && isRevealed(discovery)).toBe(true);
		expect(simulation.attention.investigating).toBe(true);
		expect(simulation.movement.isMoving).toBe(false);
	});

	it("lets the visitor travel on past a discovery they keep pointing at after the timeout", () => {
		const simulation = revealDiscovery();
		moveBesideTrack(simulation, 30, 2.5);
		pointAtDiscovery(simulation, eagerConfig.movement.investigateTimeout - 1);
		const travelled = simulation.travel.distance;

		pointAtDiscovery(simulation, 3);

		expect(simulation.travel.distance - travelled).toBeGreaterThan(1);
	});

	it("keeps the discovery through a brief spell of travel shorter than the departure grace", () => {
		const simulation = revealDiscovery();
		const discovery = simulation.discoveries.active;

		holdOnTrack(simulation, eagerConfig.discoveries.departGrace * 0.5);
		pointAway(simulation, 2);

		expect(simulation.discoveries.active?.id).toBe(discovery?.id);
		expect(simulation.discoveries.active?.phase).toBe(DiscoveryPhase.Revealed);
	});
});

describe("attending to a travel cue", () => {
	// The gramophone keeps to the trail's edge by design, so these cues are the animals placed clear of it.
	const animalCues = Object.values(DiscoveryType).filter((type) => type !== DiscoveryType.Music);

	function travelUntilCue(seed: number): Simulation {
		const simulation = new Simulation(seed, () => cueingConfig, { discoveryTypes: animalCues });
		simulation.setViewport(16 / 9, cueingConfig.travel.fov);
		runUntil(simulation, 4, () => simulation.discoveries.active !== null, () => steerOnTrack(simulation));
		return simulation;
	}

	function clearOfTrack(simulation: Simulation): boolean {
		const cue = simulation.discoveries.active;
		const viewport = simulation.viewport;
		return cue !== null && simulation.track.clearOfTrack(cue.x, cue.y + bodyCentre * cue.scale, cue.z, viewport, cueingConfig.travel);
	}

	// The first seed whose first cue is placed clear of the track, or beside it, as asked.
	function travelUntilCuePlaced(clear: boolean): Simulation {
		return firstSeedThat((seed) => {
			const simulation = travelUntilCue(seed);
			return simulation.discoveries.active && clearOfTrack(simulation) === clear ? simulation : null;
		}, 40);
	}

	it("stops travel and reveals a cue beside the track once the pointer moves onto it", () => {
		const simulation = travelUntilCuePlaced(false);
		const cue = simulation.discoveries.active;
		const speedAtCue = simulation.travel.speed;

		pointAtDiscovery(simulation, 3);
		const speedAfterPointing = simulation.travel.speed;
		pointAtDiscovery(simulation, 4);

		expect(cue?.origin).toBe(DiscoveryOrigin.Travel);
		expect(speedAfterPointing).toBeLessThan(speedAtCue);
		expect(speedAfterPointing).toBeLessThanOrEqual(cueingConfig.travel.maxSpeed * cueingConfig.travel.approachSpeed * 1.05);
		expect(simulation.movement.isMoving).toBe(false);
		expect(simulation.discoveries.active?.id).toBe(cue?.id);
		expect(cue !== null && isRevealed(cue)).toBe(true);
	});

	it("stops travel and reveals a distant cue clear of the track once the pointer moves onto it", { timeout: slowTestTimeout }, () => {
		const simulation = travelUntilCuePlaced(true);
		const cue = simulation.discoveries.active;
		const distance = cue ? distanceToBody(cue, cue.scale, simulation.spark.position) : 0;

		pointAtDiscovery(simulation, 7);

		expect(distance).toBeGreaterThan(cueingConfig.movement.investigateDistance);
		expect(simulation.movement.isMoving).toBe(false);
		expect(simulation.discoveries.active?.id).toBe(cue?.id);
		expect(cue !== null && isRevealed(cue)).toBe(true);
	});
});

describe("approach glide", () => {
	const gliding = withConfig({ terrain: { windingAmount: 0 }, discoveries: { departGrace: 10 } }, eagerConfig);
	const travel = gliding.travel;
	const glideSpeed = travel.approachSpeed * travel.maxSpeed;

	// Reveals a discovery, travels on for a while, then moves the discovery beside the trail ahead. The long
	// departure grace keeps it in place, and a new id stands in for one the visitor has not yet dismissed.
	function travelTowards(ahead: number, aside: number, settings: ExperienceConfig = gliding, cruise = 3): Simulation {
		const simulation = revealDiscovery(() => settings);
		holdOnTrack(simulation, cruise);
		const moved = moveBesideTrack(simulation, ahead, aside);
		stageDiscovery(simulation.discoveries, { id: moved.id + 1000 });
		return simulation;
	}

	function inReferenceView(simulation: Simulation, out: ScreenPoint): boolean {
		const active = simulation.discoveries.active;
		const viewport = simulation.viewport;
		return !!active && simulation.track.view.project(active.x, active.y + bodyCentre * active.scale, active.z, viewport, out);
	}

	// How far in front of the camera the discovery is, looking along the trail.
	function depthOf(simulation: Simulation): number {
		const active = simulation.discoveries.active;
		return active ? simulation.track.view.depthOf(active.x, active.y + bodyCentre * active.scale, active.z) : Number.NEGATIVE_INFINITY;
	}

	// How far the discovery lies beyond the spark in a straight line. The spark flies along the view towards the pointer,
	// and further ahead the faster the visitor travels.
	function beyondSpark(simulation: Simulation): number {
		const active = simulation.discoveries.active;
		if (!active)
			return Number.NEGATIVE_INFINITY;
		const view = simulation.track.view.position;
		return Math.hypot(active.x - view.x, active.y + bodyCentre * active.scale - view.y, active.z - view.z) - simulation.spark.distance;
	}

	function offCentre(simulation: Simulation): number {
		const screen = { x: 0, y: 0 };
		if (!inReferenceView(simulation, screen))
			throw new Error("Expected an active discovery in front of the camera.");
		return Math.max(Math.abs(screen.x), Math.abs(screen.y));
	}

	// Holds the pointer a fraction of the way from the trail to the discovery in the track's reference view, circling
	// slightly so it never counts as resting unless still is set.
	function pointPartway(simulation: Simulation, fraction: number, seconds: number, still = false, onFrame?: () => void): void {
		const target = { x: 0, y: 0 };
		const trail = { x: 0, y: 0 };
		runSimulation(simulation, seconds, () => {
			if (!still && inReferenceView(simulation, target) && simulation.track.nearestPoint(target.x, target.y, travel, trail)) {
				const phase = simulation.clock.elapsed * 6;
				simulation.pointer.setPosition(
					trail.x + (target.x - trail.x) * fraction + 0.01 * Math.sin(phase),
					trail.y + (target.y - trail.y) * fraction + 0.01 * Math.cos(phase),
				);
			}
			onFrame?.();
		});
	}

	// Holds the pointer a fixed screen distance off the trail, on the line towards the discovery.
	function pointOffTrail(simulation: Simulation, offset: number, seconds: number, onFrame?: () => void): void {
		const target = { x: 0, y: 0 };
		const trail = { x: 0, y: 0 };
		runSimulation(simulation, seconds, () => {
			if (inReferenceView(simulation, target) && simulation.track.nearestPoint(target.x, target.y, travel, trail)) {
				const length = Math.hypot(target.x - trail.x, target.y - trail.y);
				const phase = simulation.clock.elapsed * 6;
				simulation.pointer.setPosition(
					trail.x + (target.x - trail.x) * offset / length + 0.01 * Math.sin(phase),
					trail.y + (target.y - trail.y) * offset / length + 0.01 * Math.cos(phase),
				);
			}
			onFrame?.();
		});
	}

	it("glides at the same speed with the pointer partway to the discovery or on it", { timeout: slowTestTimeout }, () => {
		// Pointing at the discovery also turns the view towards it, which lets the glide run on, so that is held still here.
		const level = withConfig({ travel: { approachTurn: 0, approachTilt: 0 } }, gliding);
		const partway = travelTowards(80, 50, level);
		const onIt = travelTowards(80, 50, level);

		pointPartway(partway, 0.5, 1.5);
		pointAtDiscovery(onIt, 1.5);

		expect(partway.movement.isMoving).toBe(false);
		expect(partway.snapshot().guide).toBeLessThan(gliding.movement.stillFactor);
		expect(partway.travel.speed).toBeGreaterThan(0.2);
		// The pointer steers the camera sideways a little, which shifts how soon the discovery reaches the view edge.
		expect(Math.abs(partway.travel.speed - onIt.travel.speed)).toBeLessThan(onIt.travel.speed * 0.15);
	});

	it("keeps travelling at full speed past a far discovery on the trail ahead, under a pointer following the trail", () => {
		const simulation = travelTowards(30, 1);
		stageDiscovery(simulation.discoveries, { phase: DiscoveryPhase.Hidden });
		const { investigateRadius, investigateDistance } = gliding.movement;
		let overlapped = 0;
		let held = 0;

		holdOnTrack(simulation, 2, () => {
			const discovery = simulation.discoveries.active;
			if (!discovery || distanceToBody(discovery, discovery.scale, simulation.spark.position) <= investigateDistance)
				return;
			const screen = discoveryOnScreen(simulation);
			if (Math.hypot(screen.x - simulation.pointer.x, screen.y - simulation.pointer.y) <= investigateRadius)
				overlapped++;
			if (simulation.attention.investigating)
				held++;
		});

		expect(overlapped).toBeGreaterThan(0);
		expect(held).toBe(0);
		expect(simulation.travel.speed).toBeGreaterThan(travel.maxSpeed * 0.9);
	});

	it("glides quickly towards a far discovery and slows as it nears it", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(40, 5.5, gliding, 0);
		let far: number | undefined;
		let near: number | undefined;
		const active = simulation.discoveries.active;
		// The glide stops short of the body's edge, so a larger discovery stops it further back.
		const stopsAt = travel.approachStandoff + (active ? bodyRadius(active.type, active.scale, gliding.discoveries) : 0);

		pointPartway(simulation, 1, 30, false, () => {
			const gap = beyondSpark(simulation) - stopsAt;
			if (far === undefined && gap < travel.approachSlowDistance + 2)
				far = simulation.travel.speed;
			if (near === undefined && gap < travel.approachSlowDistance * 0.25)
				near = simulation.travel.speed;
		});

		expect(far).toBeGreaterThan(glideSpeed * 0.9);
		expect(near).toBeGreaterThan(0);
		// Travel lags the glide a little, so it is still slowing in the last quarter of the slowing distance.
		expect(near).toBeLessThan((far ?? 0) * 0.75);
	});

	it("keeps gliding with the mouse left still on the discovery until it stops short of it", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(25, 6);
		const discovery = simulation.discoveries.active;
		pointAtDiscovery(simulation, 0.1);
		const { x, y } = simulation.pointer;

		let closest = Number.POSITIVE_INFINITY;
		runSimulation(simulation, 40, () => {
			simulation.pointer.setPosition(x, y);
			closest = Math.min(closest, beyondSpark(simulation));
		});

		expect(simulation.discoveries.active?.id).toBe(discovery?.id);
		expect(closest).toBeGreaterThan(travel.approachStandoff - 0.05);
		expect(depthOf(simulation)).toBeLessThan(10);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("glides closer with the pointer on the discovery, then stops", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(60, 40);
		const withoutGlide = travelTowards(60, 40, withConfig({ travel: { approachSpeed: 0 } }, gliding));

		pointAtDiscovery(simulation, 45);
		pointAtDiscovery(withoutGlide, 45);

		expect(simulation.attention.investigating).toBe(true);
		expect(simulation.travel.speed).toBeLessThan(0.1);
		expect(simulation.travel.distance - withoutGlide.travel.distance).toBeGreaterThan(1);
	});

	it("keeps steering towards a discovery that slides out from under a still pointer near the trail", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(11, 3);
		const discovery = simulation.discoveries.active;
		pointPartway(simulation, 0.3, 0.1);
		const { x, y } = simulation.pointer;
		const startedOnIt = simulation.attention.investigating;

		let closest = Number.POSITIVE_INFINITY;
		runSimulation(simulation, 30, () => {
			simulation.pointer.setPosition(x, y);
			closest = Math.min(closest, beyondSpark(simulation));
		});

		expect(startedOnIt).toBe(true);
		expect(simulation.discoveries.active?.id).toBe(discovery?.id);
		expect(closest).toBeGreaterThan(travel.approachStandoff - 0.05);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("turns the view towards a discovery pointed at near the edge, so the glide carries the visitor towards it", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(15, 13);
		const level = travelTowards(15, 13, withConfig({ travel: { approachTurn: 0, approachTilt: 0 } }, gliding));
		const startedNearEdge = offCentre(simulation);

		pointAtDiscovery(simulation, 40);
		pointAtDiscovery(level, 40);

		expect(startedNearEdge).toBeGreaterThan(travel.approachViewEdge);
		expect(simulation.attention.turn).toBeGreaterThan(0);
		expect(simulation.travel.distance - level.travel.distance).toBeGreaterThan(3);
		expect(beyondSpark(simulation)).toBeLessThan(beyondSpark(level) - 2);
	});

	it.each([0, 0.25, 1])("turns the view just far enough to bring a discovery approachTurnTo in from the edge with yawFollow %s", (yawFollow) => {
		let settings = gliding;
		const simulation = revealDiscovery(() => settings);
		holdOnTrack(simulation, 3);
		const moved = moveBesideTrack(simulation, 15, 13);
		stageDiscovery(simulation.discoveries, { id: moved.id + 1000 });
		// The camera's parallax moves it sideways with the pointer, which leaves the discovery a little further out.
		settings = withConfig({ travel: { maxSpeed: 0, yawFollow } }, gliding);
		const startedAt = Math.abs(discoveryOnScreen(simulation).x);

		pointAtDiscovery(simulation, 8);

		expect(startedAt).toBeGreaterThan(travel.approachViewEdge);
		expect(Math.abs(Math.abs(discoveryOnScreen(simulation).x) - travel.approachTurnTo)).toBeLessThan(0.04);
	});

	it("turns the view back once the visitor points down the trail again", () => {
		const simulation = travelTowards(25, 14);
		pointAtDiscovery(simulation, 6);
		const turned = simulation.attention.turn;

		holdOnTrack(simulation, 6);

		expect(turned).toBeGreaterThan(0.1);
		expect(Math.abs(simulation.attention.turn)).toBeLessThan(0.02);
	});

	it("stops gliding before the discovery drifts beyond the view edge", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(60, 40);

		pointPartway(simulation, 0.5, 40);

		expect(offCentreOnScreen(simulation)).toBeLessThanOrEqual(travel.approachViewEdge + 0.005);
		expect(offCentreOnScreen(simulation)).toBeGreaterThan(travel.approachViewEdge - 0.1);
		expect(simulation.travel.speed).toBeLessThan(0.1);
	});

	it("keeps the discovery beyond the spark until it stops, so the spark never passes through it", { timeout: slowTestTimeout }, () => {
		const settings = withConfig({ travel: { approachViewEdge: 1 } }, gliding);
		const simulation = travelTowards(20, 4, settings, 0);
		const spread = settings.spark.distance - settings.spark.stillDistance;
		let closest = Number.POSITIVE_INFINITY;

		pointPartway(simulation, 0.8, 30, false, () => closest = Math.min(closest, beyondSpark(simulation)));

		expect(closest).toBeGreaterThan(settings.travel.approachStandoff - 0.05);
		expect(beyondSpark(simulation)).toBeLessThan(settings.travel.approachStandoff + spread + 1);
		expect(simulation.travel.speed).toBeLessThan(0.1);
	});

	it("stops the standoff short of the edge of a large animal's body rather than its middle", { timeout: slowTestTimeout }, () => {
		const footprint = 2;
		const types = Object.fromEntries(Object.keys(gliding.discoveries.types).map((type) => [type, { footprint }]));
		const settings = withConfig({ discoveries: { types } }, gliding);
		const simulation = travelTowards(25, 1.5, settings, 0);
		const scale = simulation.discoveries.active?.scale ?? 1;
		let closest = Number.POSITIVE_INFINITY;

		pointPartway(simulation, 1, 40, false, () => closest = Math.min(closest, beyondSpark(simulation)));

		expect(closest).toBeGreaterThan(travel.approachStandoff + footprint * scale - 0.05);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("still stops short of the discovery after looking at it long enough to dismiss it", { timeout: slowTestTimeout }, () => {
		const simulation = travelTowards(20, 1.5, gliding, 0);
		let closest = Number.POSITIVE_INFINITY;

		pointPartway(
			simulation,
			1,
			40 + gliding.movement.investigateTimeout,
			false,
			() => closest = Math.min(closest, beyondSpark(simulation)),
		);
		const dismissed = !simulation.attention.investigating;
		pointPartway(simulation, 1, 10, false, () => closest = Math.min(closest, beyondSpark(simulation)));

		expect(dismissed).toBe(true);
		expect(closest).toBeGreaterThan(travel.approachStandoff - 0.05);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("stops before the discovery when the track still carries the visitor towards it", () => {
		const simulation = travelTowards(30, 12);
		let closest = Number.POSITIVE_INFINITY;
		pointOffTrail(simulation, 0.2, 1, () => closest = Math.min(closest, beyondSpark(simulation)));
		const movingAfterOneSecond = simulation.movement.isMoving;

		pointOffTrail(simulation, 0.2, 15, () => closest = Math.min(closest, beyondSpark(simulation)));

		expect(movingAfterOneSecond).toBe(true);
		expect(closest).toBeGreaterThan(travel.approachStandoff - 0.05);
		expect(simulation.travel.speed).toBeLessThan(0.05);
		expect(simulation.movement.isMoving).toBe(false);
	});

	it("still passes the discovery with the pointer over the trail", () => {
		const simulation = travelTowards(30, 12);
		const staged = simulation.discoveries.active?.id;
		let lastDepth = Number.NaN;

		holdOnTrack(simulation, 8, () => {
			if (simulation.discoveries.active?.id === staged)
				lastDepth = depthOf(simulation);
		});

		expect(lastDepth).toBeLessThan(0);
	});

	it("stops as before when the pointer points into the forest away from the discovery", () => {
		const simulation = travelTowards(40, 26);
		const withoutDiscovery = travelTowards(40, 26);
		const side = discoveryOnScreen(simulation).x > 0 ? -1 : 1;
		// Sends the second traveller's discovery away, so it travels on as if there were none.
		stageDiscovery(withoutDiscovery.discoveries, { phase: DiscoveryPhase.Leaving });

		for (const each of [simulation, withoutDiscovery]) {
			each.pointer.setPosition(side * 0.8, -0.1);
			runSimulation(each, 6);
		}

		expect(simulation.snapshot().approachFactor).toBe(0);
		expect(simulation.travel.speed).toBeLessThan(0.05);
		expect(simulation.travel.distance).toBeCloseTo(withoutDiscovery.travel.distance, 5);
	});

	it("comes to rest when the pointer is left still between the trail and the discovery", () => {
		const simulation = travelTowards(60, 40);
		pointPartway(simulation, 0.5, 2);
		const gliding = simulation.travel.speed;

		pointPartway(simulation, 0.5, travel.restDelay + travel.restEase + 3, true);

		expect(gliding).toBeGreaterThan(glideSpeed * 0.3);
		expect(simulation.snapshot().approachFactor).toBe(0);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("does not glide while the brake is held", () => {
		const simulation = travelTowards(40, 26);
		// The pointer moves into place before the brake, since drawing it up under the brake drives forward.
		pointPartway(simulation, 0.5, 0.1);
		simulation.pointer.setBraking(true);

		pointPartway(simulation, 0.5, 4);

		expect(simulation.snapshot().approachFactor).toBe(0);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});
});

describe("on a narrow screen", () => {
	const phone = 390 / 844;

	function onScreen(simulation: Simulation): boolean {
		const active = simulation.discoveries.active;
		const screen: ScreenPoint = { x: 0, y: 0 };
		return !!active
			&& simulation.rig.project(active.x, active.y + bodyCentre * active.scale, active.z, simulation.viewport, screen)
			&& Math.abs(screen.x) < 1
			&& Math.abs(screen.y) < 1;
	}

	// Travels on a phone held upright, then lifts the finger, which leaves the guide resting over the trail until the
	// pause reveals a discovery.
	function pauseOnPhone(seed: number, config = eagerConfig): Simulation {
		const simulation = new Simulation(seed, () => config);
		simulation.setViewport(phone, config.travel.fov);
		holdOnTrack(simulation, 4);
		runUntil(simulation, 15, () => activeRevealed(simulation));
		return simulation;
	}

	// Drags the guide onto the discovery at a finger's steady pace and holds it there, following it as it moves.
	function dragOnto(simulation: Simulation, seconds: number, onFrame: () => void): void {
		const dragSpeed = 2;
		simulation.pointer.setHeld(true);
		runSimulation(simulation, seconds, () => {
			const target = discoveryOnScreen(simulation);
			const dx = target.x - simulation.pointer.x;
			const dy = target.y - simulation.pointer.y;
			const length = Math.hypot(dx, dy);
			const step = Math.min(length, dragSpeed * frame);
			if (length > 0.03)
				simulation.pointer.moveBy((dx / length) * step, (dy / length) * step);
			onFrame();
		});
	}

	it("reveals a discovery at nearly every pause", { timeout: slowTestTimeout }, () => {
		const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

		const revealed = seeds.filter((seed) => activeRevealed(pauseOnPhone(seed))).length;

		expect(revealed).toBeGreaterThanOrEqual(9);
	});

	it("turns the view to bring a discovery revealed off the side of the screen into view", () => {
		const simulation = firstSeedThat((seed) => {
			const paused = pauseOnPhone(seed);
			return activeRevealed(paused) && !onScreen(paused) ? paused : null;
		});
		const discovery = simulation.discoveries.active;

		runSimulation(simulation, 3);

		expect(simulation.discoveries.active?.id).toBe(discovery?.id);
		expect(simulation.attention.turn).not.toBe(0);
		expect(onScreen(simulation)).toBe(true);
	});

	// How long after a find off the side of the screen it is announced, and whether it is on the screen by then.
	function announcement(config: ExperienceConfig): { waited: number; seen: boolean } {
		const simulation = firstSeedThat((seed) => {
			const paused = pauseOnPhone(seed, config);
			return activeRevealed(paused) && !onScreen(paused) ? paused : null;
		});
		let announced = simulation.discoveries.consumeReveal();
		let waited = 0;
		runUntil(simulation, 5, () => {
			announced ??= simulation.discoveries.consumeReveal();
			return announced !== null;
		}, () => {
			waited += frame;
		});

		expect(announced).toBe(simulation.discoveries.active?.type);
		return { waited, seen: onScreen(simulation) };
	}

	it("announces a discovery found off the side of the screen once the view has turned to it", () => {
		const { waited, seen } = announcement(eagerConfig);

		expect(seen).toBe(true);
		expect(waited).toBeGreaterThan(0.1);
		expect(waited).toBeLessThan(eagerConfig.discoveries.announceWait);
	});

	it("still announces a discovery the view never turns to, after discoveries.announceWait", () => {
		const still = withConfig({ travel: { approachTurn: 0 } }, eagerConfig);

		const { waited, seen } = announcement(still);

		expect(seen).toBe(false);
		expect(waited).toBeGreaterThan(still.discoveries.announceWait - 0.1);
		expect(waited).toBeLessThan(still.discoveries.announceWait + 0.1);
	});

	// On the ground, as an animal up a tree far from the trail can reach the edge of the view before the glide reaches it.
	it("glides up to a travel cue held under the finger as it slides out towards the side of the screen", () => {
		const simulation = new Simulation(9, () => cueingConfig, { discoveryTypes: typesOn(AnchorKind.Ground) });
		simulation.setViewport(phone, cueingConfig.travel.fov);
		runUntil(simulation, 8, () => simulation.discoveries.active !== null, () => steerOnTrack(simulation));
		const cue = simulation.discoveries.active;
		if (!cue)
			throw new Error("Expected a travel cue.");
		let closest = Number.POSITIVE_INFINITY;
		let widest = 0;

		dragOnto(simulation, 12, () => {
			closest = Math.min(closest, distanceToBody(cue, cue.scale, simulation.spark.position));
			widest = Math.max(widest, Math.abs(discoveryOnScreen(simulation).x));
		});

		expect(cue.origin).toBe(DiscoveryOrigin.Travel);
		expect(widest).toBeGreaterThan(0.4);
		const stopsAt = cueingConfig.travel.approachStandoff + bodyRadius(cue.type, cue.scale, cueingConfig.discoveries);
		expect(closest).toBeLessThan(stopsAt + 0.5);
	});

	it("places a travel cue on the screen, where its eyes can be seen", () => {
		const simulation = firstSeedThat((seed) => {
			const travelling = new Simulation(seed, () => cueingConfig);
			travelling.setViewport(phone, cueingConfig.travel.fov);
			runUntil(travelling, 6, () => travelling.discoveries.active !== null, () => steerOnTrack(travelling));
			return travelling.discoveries.active ? travelling : null;
		});

		expect(simulation.discoveries.active?.origin).toBe(DiscoveryOrigin.Travel);
		expect(onScreen(simulation)).toBe(true);
	});

	// Pointing at a discovery turns the view on any screen, so the pointer must not be resting on this one.
	it("leaves the view still when a discovery is revealed on a wide screen", () => {
		const simulation = revealDiscovery(() => eagerConfig, ({ attention }) => !attention.investigating);

		runSimulation(simulation, 3);

		expect(activeRevealed(simulation)).toBe(true);
		expect(simulation.attention.turn).toBe(0);
	});
});
