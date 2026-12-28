// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiscoveryType } from "@/experience/types/Discovery";
import { comfortStorage } from "@/storage/storageKeys";
import { MotionPreference } from "@/types/MotionPreference";
import { memoryStorage } from "../test/storage";
import { comfortLayer, defaultComfort, motionReduced, useComfortStore } from "./comfortStore";

describe("useComfortStore", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", memoryStorage());
		useComfortStore.setState(defaultComfort);
	});

	it("saves the visitor's choices", () => {
		useComfortStore.getState().setEasyMovement(true);
		useComfortStore.getState().setMotion(MotionPreference.Reduced);

		const saved = JSON.parse(localStorage.getItem(comfortStorage.key) ?? "{}") as { state?: unknown };

		expect(saved.state).toEqual({ ...defaultComfort, easyMovement: true, motion: MotionPreference.Reduced });
	});

	it("restores saved choices, falling back to the defaults for anything it does not recognise", async () => {
		const state = { motion: "dizzy", startlingScenes: false, cardsStay: "yes", easyMovement: true };
		localStorage.setItem(comfortStorage.key, JSON.stringify({ state, version: comfortStorage.version }));

		await useComfortStore.persist.rehydrate();

		expect(useComfortStore.getState()).toMatchObject({
			motion: MotionPreference.System,
			startlingScenes: false,
			cardsStay: false,
			easyMovement: true,
			stopForEyes: false,
		});
	});
});

describe("motionReduced", () => {
	it.each([
		[MotionPreference.System, true, true],
		[MotionPreference.System, false, false],
		[MotionPreference.Reduced, false, true],
		[MotionPreference.Full, true, false],
	])("with %s and the system asking for reduced motion %s, reduces motion: %s", (motion, systemReduced, expected) => {
		expect(motionReduced(motion, systemReduced)).toBe(expected);
	});
});

describe("comfortLayer", () => {
	it("sets the forest's easy movement and cards from the choices", () => {
		const layer = comfortLayer({ ...defaultComfort, easyMovement: true, cardsStay: true });

		expect(layer).toEqual({ accessibility: { easyMovement: true, stopForEyes: false }, ui: { cardsStay: true } });
	});

	it("turns the Yowie off when startling scenes are off", () => {
		const layer = comfortLayer({ ...defaultComfort, startlingScenes: false });

		expect(layer).toMatchObject({ discoveries: { types: { [DiscoveryType.Yowie]: { enabled: false } } } });
	});
});
