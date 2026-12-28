import { describe, expect, it } from "vitest";
import { SceneStep } from "../types/ShelterScene";
import { advanceScene, scenePace, settleScene, stirScene, waitingScene } from "./shelterScenes";

describe("scenePace", () => {
	it("follows the motion scale under reduced motion, but never stops", () => {
		expect(scenePace(1)).toBe(1);
		expect(scenePace(0.35)).toBe(0.35);
		expect(scenePace(0)).toBeGreaterThan(0);
	});
});

describe("shelter scenes", () => {
	it("wait without moving on until they are stirred", () => {
		const scene = waitingScene();

		const played = advanceScene(scene, 5, 0.5);

		expect(played).toBe(false);
		expect(scene).toEqual({ step: SceneStep.Waiting, time: 0 });
	});

	it("play once they have stirred for the stir time, reporting the reveal on that frame alone", () => {
		const scene = waitingScene();
		stirScene(scene);

		const early = advanceScene(scene, 0.4, 0.5);
		const reveal = advanceScene(scene, 0.2, 0.5);
		const later = advanceScene(scene, 0.2, 0.5);

		expect([early, reveal, later]).toEqual([false, true, false]);
		expect(scene.step).toBe(SceneStep.Playing);
		expect(scene.time).toBeCloseTo(0.3, 6);
	});

	it("are not stirred again once they play", () => {
		const scene = waitingScene();
		stirScene(scene);
		advanceScene(scene, 1, 0.5);

		stirScene(scene);

		expect(scene.step).toBe(SceneStep.Playing);
	});

	it("settle back to wait from stirring, ready to be stirred again", () => {
		const scene = waitingScene();
		stirScene(scene);
		advanceScene(scene, 0.3, 0.5);

		settleScene(scene);

		expect(scene).toEqual({ step: SceneStep.Waiting, time: 0 });
	});
});
