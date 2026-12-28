import { SceneStep, type ShelterScene } from "../types/ShelterScene";

// A scene holds the only discovery slot until it has played out, so it never runs slower than this, however little
// motion the visitor asks for.
const slowestPace = 0.2;

// The pace of a scene's motion time, against real time.
export function scenePace(motionScale: number): number {
	return Math.max(motionScale, slowestPace);
}

export function waitingScene(): ShelterScene {
	return { step: SceneStep.Waiting, time: 0 };
}

// The torch has lit the inside for long enough, so the scene begins to stir.
export function stirScene(scene: ShelterScene): void {
	if (scene.step !== SceneStep.Waiting)
		return;

	scene.step = SceneStep.Stirring;
	scene.time = 0;
}

// A scene that stirred settles back to wait, as the Yowie does when the visitor walks away before it lunges.
export function settleScene(scene: ShelterScene): void {
	scene.step = SceneStep.Waiting;
	scene.time = 0;
}

// Moves the scene on by a frame of motion time. Returns true on the frame it starts to play, which is its reveal.
export function advanceScene(scene: ShelterScene, motionDt: number, stirTime: number): boolean {
	if (scene.step === SceneStep.Waiting)
		return false;

	scene.time += motionDt;
	if (scene.step === SceneStep.Playing || scene.time < stirTime)
		return false;

	scene.step = SceneStep.Playing;
	scene.time -= stirTime;
	return true;
}
