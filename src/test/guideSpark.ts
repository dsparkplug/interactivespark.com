import type { Simulation } from "../experience/simulation/Simulation";
import { frame, runFrames } from "./frames";
import { pointAlongTrack, simulationTrack } from "./trackPoints";

const wobble = 0.03;
const wobbleRate = 6;
const awayX = 0.8;
const awayY = -0.1;
const trackMiddle = 0.5;
const screen = { x: 0, y: 0 };

// Puts the pointer over the middle of the projected trail for the coming frame, circling it slightly so it never
// counts as resting.
export function steerOnTrack(simulation: Simulation): void {
	if (!pointAlongTrack(simulationTrack(simulation), trackMiddle, screen)) {
		screen.x = 0;
		screen.y = -0.15;
	}
	const phase = simulation.clock.elapsed * wobbleRate;
	simulation.pointer.setPosition(screen.x + wobble * Math.sin(phase), screen.y + wobble * Math.cos(phase));
}

// Holds the pointer over the middle of the projected trail, steering as steerOnTrack does on every frame.
export function holdOnTrack(simulation: Simulation, seconds: number, onFrame?: () => void): void {
	runFrames(seconds, () => {
		steerOnTrack(simulation);
		simulation.tick(frame);
		onFrame?.();
	});
}

// Points to the side of the trail, away from where it bends, and holds the pointer still so the traveller pauses.
export function pointAway(simulation: Simulation, seconds: number, onFrame?: () => void): void {
	const side = pointAlongTrack(simulationTrack(simulation), 1, screen) && screen.x > 0 ? -1 : 1;
	simulation.pointer.setPosition(side * awayX, awayY);
	runFrames(seconds, () => {
		simulation.tick(frame);
		onFrame?.();
	});
}

export function travelThenPause(simulation: Simulation, travelSeconds: number, pauseSeconds: number, onFrame?: () => void): void {
	holdOnTrack(simulation, travelSeconds, onFrame);
	pointAway(simulation, pauseSeconds, onFrame);
}
