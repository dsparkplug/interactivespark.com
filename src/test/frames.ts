import type { Simulation } from "../experience/simulation/Simulation";

export const frame = 1 / 60;

// Calls the step once for each frame in the given number of seconds, stopping early once done returns true.
export function runFrames(seconds: number, step: () => void, done: () => boolean = () => false): void {
	for (let i = 0; i < seconds / frame && !done(); i++)
		step();
}

// Ticks the simulation for the given number of seconds, calling beforeTick before each frame.
export function runSimulation(simulation: Simulation, seconds: number, beforeTick?: () => void): void {
	runFrames(seconds, () => {
		beforeTick?.();
		simulation.tick(frame);
	});
}

// Ticks the simulation until done returns true or the seconds run out, calling beforeTick before each frame.
export function runUntil(simulation: Simulation, seconds: number, done: () => boolean, beforeTick?: () => void): void {
	runFrames(seconds, () => {
		beforeTick?.();
		simulation.tick(frame);
	}, done);
}
