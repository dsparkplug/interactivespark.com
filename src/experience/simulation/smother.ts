import { smoothstep } from "../shared/smoothstep";

// The light being put out and brought back, as the Yowie's hand closes over the spark. It belongs to the scene
// runner rather than to a discovery, since it outlives the discovery it removes.
export enum SmotherStep {
	Off = "off",
	Closing = "closing",
	Dark = "dark",
	Returning = "returning",
}

export interface Smother {
	step: SmotherStep;
	time: number;
	// 0 with the light as usual, 1 with it fully out.
	level: number;
}

export interface SmotherTimes {
	smotherTime: number;
	darkTime: number;
	wakeTime: number;
}

export function smother(): Smother {
	return { step: SmotherStep.Off, time: 0, level: 0 };
}

export function closeSmother(state: Smother): void {
	if (state.step !== SmotherStep.Off)
		return;

	state.step = SmotherStep.Closing;
	state.time = 0;
}

// Moves the smother on by a frame of motion time, through each step in turn, carrying any time left over into the next.
export function advanceSmother(state: Smother, motionDt: number, times: Readonly<SmotherTimes>): void {
	if (state.step === SmotherStep.Off)
		return;

	state.time += motionDt;
	if (state.step === SmotherStep.Closing && state.time >= times.smotherTime) {
		state.step = SmotherStep.Dark;
		state.time -= times.smotherTime;
	}
	if (state.step === SmotherStep.Dark && state.time >= times.darkTime) {
		state.step = SmotherStep.Returning;
		state.time -= times.darkTime;
	}
	if (state.step === SmotherStep.Returning && state.time >= times.wakeTime) {
		state.step = SmotherStep.Off;
		state.time = 0;
	}
	state.level = smotherLevel(state, times);
}

function smotherLevel(state: Readonly<Smother>, times: Readonly<SmotherTimes>): number {
	switch (state.step) {
		case SmotherStep.Off:
			return 0;
		case SmotherStep.Closing:
			return times.smotherTime > 0 ? smoothstep(0, times.smotherTime, state.time) : 1;
		case SmotherStep.Dark:
			return 1;
		case SmotherStep.Returning:
			return times.wakeTime > 0 ? 1 - smoothstep(0, times.wakeTime, state.time) : 0;
	}
}
