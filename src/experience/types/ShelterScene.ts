// Where the scene inside a bus shelter has got to. Each scene waits for the torch to light the inside, stirs for a
// moment, and then plays, which is when its card appears.
export enum SceneStep {
	Waiting = "waiting",
	Stirring = "stirring",
	Playing = "playing",
}

// A point on the ground, in the forest's own space.
export interface RoutePoint {
	x: number;
	z: number;
}

export interface ShelterScene {
	step: SceneStep;
	// Motion time spent in the current step, so the scene slows under reduced motion (see scenePace).
	time: number;
	// The way a figure runs from the shelter, worked out once as a scene that has one starts to stir.
	route?: readonly RoutePoint[];
	// For a scene that follows the spark, how far across the ground the spark was when the scene stirred, and the moment
	// on the scene's clock (see sceneClock) at which it went out of reach.
	stirDistance?: number;
	leftAt?: number;
	// Whether the visitor has stopped at the shelter since finding it, so it no longer draws the torch.
	torchFreed?: boolean;
	// The preview page has no trail to run across, so a figure there runs a set route over and over.
	preview?: boolean;
}

// Seconds of motion time since the scene began to stir, or 0 while it waits for the torch.
export function sceneClock(scene: Readonly<ShelterScene>, stirTime: number): number {
	if (scene.step === SceneStep.Waiting)
		return 0;
	return scene.step === SceneStep.Stirring ? scene.time : stirTime + scene.time;
}
