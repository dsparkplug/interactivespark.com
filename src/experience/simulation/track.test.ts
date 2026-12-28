import { describe, expect, it, vi } from "vitest";
import { noPlants, withConfig } from "../../test/configs";
import { frame, runFrames, runSimulation } from "../../test/frames";
import { flatGround } from "../../test/ground";
import { holdOnTrack, pointAway } from "../../test/guideSpark";
import { rigInput } from "../../test/rigInput";
import { slowTestTimeout } from "../../test/timeouts";
import { pointAlongTrack, simulationTrack } from "../../test/trackPoints";
import type { ExperienceConfig } from "../config/schema";
import { MovementState } from "../types/MovementState";
import type { ScreenPoint } from "../types/ScreenPoint";
import { PointerTracker } from "./PointerTracker";
import { Simulation } from "./Simulation";
import { TrackGlow } from "./TrackGlow";
import { TrackGuide, type TrackInput } from "./TrackGuide";

const config = withConfig(noPlants);
const viewport = { aspect: 16 / 9, fov: config.travel.fov };
const straight = withConfig({ ...noPlants, terrain: { windingAmount: 0 } });
const winding = withConfig({ ...noPlants, terrain: { windingAmount: 1.6, windingFrequency: 0.06 } });

// The position-only track factor for a pointer at (x, y), looking along the trail from the given distance.
function onTrackAt(simulation: Simulation, settings: ExperienceConfig, distance: number, x: number, y: number): number {
	const guide = new TrackGuide(simulation.trailCurve, simulation.ground);
	simulation.ground.setFocus(distance);
	guide.update({ rig: rigInput({ distance }), pointer: new PointerTracker(x, y), viewport }, frame, settings.travel);
	return guide.onTrack;
}

function trackPointAt(simulation: Simulation, settings: ExperienceConfig, distance: number, fraction: number): ScreenPoint {
	const guide = new TrackGuide(simulation.trailCurve, simulation.ground);
	const point: ScreenPoint = { x: 0, y: 0 };
	guide.update({ rig: rigInput({ distance }), pointer: new PointerTracker(), viewport }, frame, settings.travel);
	const { trailCurve: trail, ground } = simulation;
	pointAlongTrack({ view: guide.view, trail, ground, distance, viewport, settings: settings.travel }, fraction, point);
	return point;
}

describe("TrackGuide", () => {
	it("measures the trail from a view that rides the same suspension as the camera", () => {
		const simulation = new Simulation(3, () => straight);
		const ground = flatGround();
		const guide = new TrackGuide(simulation.trailCurve, ground);
		const rig = rigInput({ distance: 40, motionScale: 0 });
		const input: Readonly<TrackInput> = { rig, pointer: new PointerTracker(0, 0), viewport };
		runFrames(0.5, () => guide.update(input, frame, straight.travel));

		ground.height = 0.2;
		guide.update(input, frame, straight.travel);

		expect(guide.view.position.y - straight.travel.cameraHeight).toBeLessThan(0.05);
	});

	it("is 1 on the track, 0 beyond the outer radius and falls steadily between", () => {
		const simulation = new Simulation(3, () => straight);
		const onTrack = trackPointAt(simulation, straight, 0, 0.5);
		const factors: number[] = [];

		for (let offset = 0; offset <= 0.6; offset += 0.025)
			factors.push(onTrackAt(simulation, straight, 0, onTrack.x + offset, onTrack.y));

		expect(factors[0]).toBe(1);
		expect(factors[factors.length - 1]).toBe(0);
		for (let i = 1; i < factors.length; i++)
			expect(factors[i]).toBeLessThanOrEqual(factors[i - 1] ?? 1);
		expect(factors.filter((factor) => factor > 0 && factor < 1).length).toBeGreaterThan(5);
	});

	it("counts vertical distance from the track less than horizontal distance", () => {
		const simulation = new Simulation(3, () => straight);
		const onTrack = trackPointAt(simulation, straight, 0, 0);

		const across = onTrackAt(simulation, straight, 0, onTrack.x + 0.3, onTrack.y);
		const below = onTrackAt(simulation, straight, 0, onTrack.x, onTrack.y - 0.3);

		expect(below).toBeGreaterThan(across);
	});

	it("gives a centred pointer a lower factor at a bend when the measured track starts further away", () => {
		const simulation = new Simulation(4, () => winding);
		const close = withConfig({ ...noPlants, terrain: { windingAmount: 1.6, windingFrequency: 0.06 }, travel: { trackNear: 1 } });
		const distant = withConfig({ ...noPlants, terrain: { windingAmount: 1.6, windingFrequency: 0.06 }, travel: { trackNear: 8 } });
		let bend = 0;
		let sharpest = 0;
		for (let distance = 0; distance < 300; distance += 2) {
			const sideways = Math.abs(trackPointAt(simulation, distant, distance, 1).x);
			if (sideways > sharpest) {
				sharpest = sideways;
				bend = distance;
			}
		}

		const withClose = onTrackAt(simulation, close, bend, 0, -0.2);
		const withDistant = onTrackAt(simulation, distant, bend, 0, -0.2);

		expect(withDistant).toBeLessThan(withClose);
	});

	it("settles rather than oscillating while the pointer is held beside the track", () => {
		const simulation = new Simulation(6, () => straight);
		const factors: number[] = [];
		simulation.tick(frame);
		const onTrack = { x: 0, y: 0 };
		pointAlongTrack(simulationTrack(simulation, straight.travel), 0.5, onTrack);
		simulation.pointer.setPosition(onTrack.x + 0.25, onTrack.y);
		simulation.pointer.setHeld(true);

		runSimulation(simulation, 3, () => factors.push(simulation.track.factor));
		const settled = factors.slice(Math.round(1 / frame));
		const final = factors[factors.length - 1] ?? 0;

		expect(final).toBeGreaterThan(0.2);
		expect(final).toBeLessThan(0.9);
		for (const factor of settled)
			expect(Math.abs(factor - final)).toBeLessThan(0.02);
	});

	it("measures the track the same however strongly the camera turns towards the pointer", () => {
		// A cue is placed by where the camera looks, and gliding towards one would change the travel.
		const turning = withConfig({
			...noPlants,
			terrain: { windingAmount: 0 },
			travel: { yawFollow: 1, parallax: 2 },
			discoveries: { cueProbability: 0 },
		});
		const steady = withConfig({
			...noPlants,
			terrain: { windingAmount: 0 },
			travel: { yawFollow: 0, parallax: 0 },
			discoveries: { cueProbability: 0 },
		});
		const a = new Simulation(6, () => turning);
		const b = new Simulation(6, () => steady);

		for (const simulation of [a, b]) {
			simulation.pointer.setPosition(0.3, -0.15);
			simulation.pointer.setHeld(true);
			runSimulation(simulation, 2);
		}

		expect(a.track.factor).toBeCloseTo(b.track.factor, 5);
		expect(a.travel.distance).toBeCloseTo(b.travel.distance, 5);
	});
});

describe("resting and leaving", () => {
	it("keeps travelling while the pointer moves over the track", () => {
		const simulation = new Simulation(2, () => config);

		holdOnTrack(simulation, 8);

		expect(simulation.movement.state).toBe(MovementState.Moving);
		expect(simulation.travel.speed).toBeGreaterThan(config.travel.maxSpeed * 0.8);
	});

	it("comes to rest once the pointer has been perfectly still for the rest delay and ease", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 2);
		const settings = config.travel;

		runSimulation(simulation, settings.restDelay * 0.9);
		const beforeDelay = simulation.track.factor;
		runSimulation(simulation, settings.restDelay * 0.1 + settings.restEase + 0.5);
		const rested = simulation.track.factor;
		runSimulation(simulation, 4);

		expect(beforeDelay).toBeGreaterThan(0.9);
		expect(rested).toBe(0);
		expect(simulation.movement.isMoving).toBe(false);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("resumes travel as soon as the pointer moves again", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 2);
		runSimulation(simulation, config.travel.restDelay + config.travel.restEase + 1);

		holdOnTrack(simulation, 0.2);

		expect(simulation.track.factor).toBeGreaterThan(0.9);
		expect(simulation.movement.isMoving).toBe(true);
	});

	it("keeps travelling while a finger is held still on the screen", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 1);

		simulation.pointer.setHeld(true);
		runSimulation(simulation, 10);

		expect(simulation.track.factor).toBeGreaterThan(0.5);
		expect(simulation.movement.isMoving).toBe(true);
	});

	it("waits for the first movement before travelling", () => {
		const simulation = new Simulation(2, () => straight);

		runSimulation(simulation, 2);

		expect(simulation.travel.distance).toBe(0);
	});

	it("coasts to a stop when the pointer leaves the window", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 3);
		const travelled = simulation.travel.distance;

		simulation.pointer.leave();
		runSimulation(simulation, 0.1);
		const factor = simulation.track.factor;
		runSimulation(simulation, 5);

		expect(factor).toBe(0);
		expect(simulation.travel.distance).toBeGreaterThan(travelled + 0.5);
		expect(simulation.travel.speed).toBeLessThan(0.05);
		expect(simulation.movement.isMoving).toBe(false);
	});
});

describe("braking", () => {
	it("treats the pointer as off the track, so a pause begins after the short pause", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 3);

		simulation.pointer.setBraking(true);
		holdOnTrack(simulation, config.movement.shortPause + 0.2);

		expect(simulation.track.factor).toBeGreaterThan(0.9);
		expect(simulation.snapshot().guide).toBe(0);
		expect(simulation.movement.isMoving).toBe(false);
	});

	it("brings travel to a stop while the pointer stays over the track", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 4);
		const speed = simulation.travel.speed;

		simulation.pointer.setBraking(true);
		holdOnTrack(simulation, 1.5);

		expect(speed).toBeGreaterThan(config.travel.maxSpeed * 0.8);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("resumes travel when the brake is released with the pointer over the track", () => {
		const simulation = new Simulation(2, () => straight);
		holdOnTrack(simulation, 4);
		simulation.pointer.setBraking(true);
		holdOnTrack(simulation, 1.5);

		simulation.pointer.setBraking(false);
		holdOnTrack(simulation, 2);

		expect(simulation.movement.isMoving).toBe(true);
		expect(simulation.travel.speed).toBeGreaterThan(config.travel.maxSpeed * 0.5);
	});
});

const fullDrag = config.travel.reverseDeadZone + config.travel.reverseRange + 0.05;
const quietSettings = {
	...noPlants,
	terrain: { windingAmount: 0 },
	discoveries: { revealProbability: 0, cueProbability: 0 },
};
const quiet = withConfig(quietSettings);

// Brakes with the guide where it is, then draws it down (or up, for a negative drag) and holds it there.
function brakeAndDrag(simulation: Simulation, drag: number, seconds: number, onFrame?: () => void): void {
	const { x, y } = simulation.pointer;
	simulation.pointer.setBraking(true);
	simulation.pointer.setPosition(x, y - drag);
	runSimulation(simulation, seconds, onFrame);
}

describe("reversing", () => {
	const fastestReverse = config.travel.reverseSpeed * config.travel.maxSpeed;

	function slowestSpeedWhileDragging(drag: number): number {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 4);
		let slowest = 0;

		brakeAndDrag(simulation, drag, 3, () => {
			slowest = Math.min(slowest, simulation.travel.speed);
		});

		return slowest;
	}

	it("backs along the trail once stopped when the guide is drawn down past the dead zone, without moving again", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 4);
		const states = new Set<MovementState>();

		brakeAndDrag(simulation, fullDrag, 1.5);
		const stopped = simulation.travel.distance;
		runSimulation(simulation, 2, () => {
			states.add(simulation.movement.state);
		});

		expect(simulation.travel.speed).toBeLessThan(-fastestReverse * 0.5);
		expect(simulation.travel.distance).toBeLessThan(stopped - 1);
		expect(states.has(MovementState.Moving)).toBe(false);
	});

	it("stays stopped for a drag within the dead zone", () => {
		const withinDeadZone = slowestSpeedWhileDragging(config.travel.reverseDeadZone * 0.8);

		expect(withinDeadZone).toBe(0);
	});

	it("reverses faster with a longer drag but never faster than the reverse speed", () => {
		const partial = slowestSpeedWhileDragging(config.travel.reverseDeadZone + config.travel.reverseRange * 0.4);
		const full = slowestSpeedWhileDragging(fullDrag);
		const beyond = slowestSpeedWhileDragging(fullDrag + 0.3);

		expect(partial).toBeLessThan(0);
		expect(full).toBeLessThan(partial);
		expect(beyond).toBeGreaterThanOrEqual(-fastestReverse - 1e-9);
		expect(full).toBeGreaterThanOrEqual(-fastestReverse - 1e-9);
	});

	it("never backs further than the reverse limit behind the furthest point, and slows before reaching it", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 6);
		const furthest = (): number => simulation.travel.furthest;
		let nearest = Number.POSITIVE_INFINITY;
		let fastest = 0;
		let fastestNearLimit = 0;

		brakeAndDrag(simulation, fullDrag, 20, () => {
			const room = simulation.travel.distance - (furthest() - config.travel.reverseLimit);
			nearest = Math.min(nearest, room);
			fastest = Math.min(fastest, simulation.travel.speed);
			if (room < 0.25)
				fastestNearLimit = Math.min(fastestNearLimit, simulation.travel.speed);
		});

		expect(furthest()).toBeGreaterThan(config.travel.reverseLimit * 2);
		expect(nearest).toBeGreaterThanOrEqual(0);
		expect(nearest).toBeLessThan(0.5);
		expect(fastestNearLimit).toBeGreaterThan(fastest * 0.3);
	});

	it("never backs past the start of the trail", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 1.5);
		let nearest = Number.POSITIVE_INFINITY;

		brakeAndDrag(simulation, fullDrag, 10, () => {
			nearest = Math.min(nearest, simulation.travel.distance);
		});

		expect(simulation.travel.furthest).toBeLessThan(config.travel.reverseLimit);
		expect(nearest).toBeGreaterThanOrEqual(0);
		expect(nearest).toBeLessThan(0.5);
	});

	it("slows to a stop when the brake is released, then travels forwards from the track factor", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 4);
		brakeAndDrag(simulation, fullDrag, 2.5);
		const reversing = simulation.travel.speed;
		let stopped = false;
		let forwardBeforeStopping = false;

		simulation.pointer.setBraking(false);
		holdOnTrack(simulation, 4, () => {
			const speed = simulation.travel.speed;
			if (speed === 0)
				stopped = true;
			else if (speed > 0 && !stopped)
				forwardBeforeStopping = true;
		});

		expect(reversing).toBeLessThan(0);
		expect(stopped).toBe(true);
		expect(forwardBeforeStopping).toBe(false);
		expect(simulation.movement.isMoving).toBe(true);
		expect(simulation.travel.speed).toBeGreaterThan(config.travel.maxSpeed * 0.5);
	});

	it("keeps the forest and the travel cue distance where they were while backing up and returning", () => {
		const simulation = new Simulation(2, () => quiet);
		holdOnTrack(simulation, 4);
		brakeAndDrag(simulation, fullDrag, 1.5);
		const furthest = simulation.travel.furthest;
		const versions = Array.from({ length: simulation.forest.slotCount }, (_, slot) => simulation.forest.versionAt(slot));
		// The simulation passes the same input object on every tick, so each call's value is copied as it arrives.
		const travelled: number[] = [];
		const update = simulation.discoveries.update.bind(simulation.discoveries);
		vi.spyOn(simulation.discoveries, "update").mockImplementation((input, dt, settings) => {
			travelled.push(input.travelled);
			update(input, dt, settings);
		});

		runSimulation(simulation, 3);
		const backedUpTo = simulation.travel.distance;
		const versionsAfterReversing = Array.from({ length: simulation.forest.slotCount }, (_, slot) => simulation.forest.versionAt(slot));
		simulation.pointer.setBraking(false);
		holdOnTrack(simulation, 0.5);

		expect(backedUpTo).toBeLessThan(furthest - 3);
		expect(simulation.travel.distance).toBeLessThan(furthest);
		expect(versionsAfterReversing).toEqual(versions);
		expect(travelled.length).toBeGreaterThan(100);
		expect(travelled.every((value) => value === furthest)).toBe(true);
	});
});

describe("driving forward", () => {
	const fastestForward = config.travel.dragForwardSpeed * config.travel.maxSpeed;

	// Travels, then points off the trail for long enough to come to rest there.
	function stopOffTrack(simulation: Simulation): void {
		holdOnTrack(simulation, 4);
		pointAway(simulation, 6);
	}

	function fastestSpeedWhileDragging(drag: number, settings = quiet): number {
		const simulation = new Simulation(2, () => settings);
		stopOffTrack(simulation);
		let fastest = 0;

		brakeAndDrag(simulation, -drag, 3, () => {
			fastest = Math.max(fastest, simulation.travel.speed);
		});

		return fastest;
	}

	it("travels on from a stop off the trail when the guide is drawn up past the dead zone under the brake", () => {
		const simulation = new Simulation(2, () => quiet);
		stopOffTrack(simulation);
		const stopped = simulation.travel.distance;
		const restingSpeed = simulation.travel.speed;

		brakeAndDrag(simulation, -fullDrag, 3);

		expect(restingSpeed).toBeLessThan(0.01);
		expect(simulation.track.onTrack).toBeLessThan(0.1);
		expect(simulation.travel.distance).toBeGreaterThan(stopped + 2);
		expect(simulation.movement.isMoving).toBe(true);
	});

	it("stays stopped for an upward drag within the dead zone", () => {
		const fastest = fastestSpeedWhileDragging(config.travel.reverseDeadZone * 0.8);

		expect(fastest).toBeLessThan(0.01);
	});

	it("drives faster with a longer drag but never faster than the drag forward speed", { timeout: slowTestTimeout }, () => {
		const partial = fastestSpeedWhileDragging(config.travel.reverseDeadZone + config.travel.reverseRange * 0.6);
		const full = fastestSpeedWhileDragging(fullDrag);
		const beyond = fastestSpeedWhileDragging(fullDrag + 0.3);

		expect(partial).toBeGreaterThan(0.5);
		expect(full).toBeGreaterThan(partial);
		expect(full).toBeGreaterThan(fastestForward * 0.9);
		expect(beyond).toBeLessThanOrEqual(fastestForward + 1e-9);
	});

	it("brakes to a stop again once the guide returns to where the brake began", () => {
		const simulation = new Simulation(2, () => quiet);
		stopOffTrack(simulation);
		brakeAndDrag(simulation, -fullDrag, 3);
		const driving = simulation.travel.speed;

		simulation.pointer.setPosition(simulation.pointer.x, simulation.pointer.y - fullDrag);
		runSimulation(simulation, 1.5);

		expect(driving).toBeGreaterThan(fastestForward * 0.9);
		expect(simulation.travel.speed).toBeLessThan(0.05);
	});

	it("counts as travelling, so releasing the brake off the trail begins a fresh pause", () => {
		const simulation = new Simulation(2, () => quiet);
		stopOffTrack(simulation);
		brakeAndDrag(simulation, -fullDrag, 3);
		const driving = simulation.movement.state;

		simulation.pointer.setBraking(false);
		runSimulation(simulation, config.movement.shortPause + 0.2);

		expect(driving).toBe(MovementState.Moving);
		expect(simulation.movement.state).toBe(MovementState.ShortPause);
	});

	it("keeps driving while the guide rests on a discovery that would hold ordinary travel", () => {
		const simulation = new Simulation(2, () => quiet);
		stopOffTrack(simulation);
		const stopped = simulation.travel.distance;
		vi.spyOn(simulation.attention, "update").mockReturnValue(0);

		brakeAndDrag(simulation, -fullDrag, 3);

		expect(simulation.travel.distance).toBeGreaterThan(stopped + 2);
	});

	it("stays stopped for an upward drag when the drag forward speed is 0", () => {
		const off = withConfig({ ...quietSettings, travel: { dragForwardSpeed: 0 } });

		const fastest = fastestSpeedWhileDragging(fullDrag, off);

		expect(fastest).toBeLessThan(0.01);
	});
});

describe("TrackGlow", () => {
	it("glows near the centre of the trail and fades once the pointer strays from it", () => {
		const simulation = new Simulation(3, () => straight);

		holdOnTrack(simulation, 2);
		const centred = simulation.trackGlow.amount;
		pointAway(simulation, 2);
		const away = simulation.trackGlow.amount;

		expect(centred).toBeGreaterThan(0.95);
		expect(away).toBeLessThan(0.05);
	});

	it("fades while the pointer rests at the centre of the trail", () => {
		const simulation = new Simulation(3, () => straight);
		holdOnTrack(simulation, 2);
		const moving = simulation.trackGlow.amount;

		runSimulation(simulation, straight.travel.restDelay + straight.travel.restEase + 1);

		expect(moving).toBeGreaterThan(0.9);
		expect(simulation.trackGlow.amount).toBeLessThan(0.05);
	});

	it("glints when the pointer reaches the centre and not again until it has strayed", () => {
		const simulation = new Simulation(3, () => straight);
		pointAway(simulation, 2);
		let previous = simulation.trackGlow.glint;
		let peak = 0;
		let rises = 0;

		holdOnTrack(simulation, 2.5, () => {
			const glint = simulation.trackGlow.glint;
			peak = Math.max(peak, glint);
			if (glint > previous)
				rises++;
			previous = glint;
		});

		expect(peak).toBeGreaterThan(0.9);
		expect(rises).toBe(1);
		expect(previous).toBeLessThan(0.05);
	});

	it("glints again once the pointer has strayed to where the glow begins and come back", () => {
		const glow = new TrackGlow();
		const { trackGlowInner, trackGlowOuter } = config.spark;
		glow.update({ distance: 0, awake: 1 }, frame, config.spark);
		glow.update({ distance: trackGlowOuter, awake: 1 }, 2, config.spark);
		const faded = glow.glint;

		glow.update({ distance: trackGlowInner / 2, awake: 1 }, frame, config.spark);

		expect(faded).toBeLessThan(0.05);
		expect(glow.glint).toBe(1);
	});

	it("does not glint when the trail sweeps under a pointer that has rested or left the window", () => {
		const glow = new TrackGlow();
		glow.update({ distance: config.spark.trackGlowOuter, awake: 0.06 }, frame, config.spark);

		glow.update({ distance: 0, awake: 0.06 }, frame, config.spark);

		expect(glow.glint).toBe(0);
	});
});
