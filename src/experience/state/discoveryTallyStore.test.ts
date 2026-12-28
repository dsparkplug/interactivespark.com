// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { discoveryTallyStorage } from "@/storage/storageKeys";
import { memoryStorage, throwingStorage } from "../../test/storage";
import { DiscoveryType } from "../types/Discovery";
import { maxDiscoveryCount, useDiscoveryTallyStore } from "./discoveryTallyStore";

function saved(): unknown {
	return (JSON.parse(localStorage.getItem(discoveryTallyStorage.key) ?? "{}") as { state?: unknown }).state;
}

describe("useDiscoveryTallyStore", () => {
	beforeEach(() => {
		vi.stubGlobal("localStorage", memoryStorage());
		useDiscoveryTallyStore.getState().clear();
	});

	it("counts each reveal by type", () => {
		const { record } = useDiscoveryTallyStore.getState();

		record(DiscoveryType.Kangaroo);
		record(DiscoveryType.Kangaroo);
		record(DiscoveryType.Koala);

		expect(useDiscoveryTallyStore.getState().counts).toEqual({ [DiscoveryType.Kangaroo]: 2, [DiscoveryType.Koala]: 1 });
	});

	it("marks the latest reveal with a new serial each time, even for the same type", () => {
		const { record } = useDiscoveryTallyStore.getState();

		record(DiscoveryType.Wombat);
		const first = useDiscoveryTallyStore.getState().latest;
		record(DiscoveryType.Wombat);

		expect(useDiscoveryTallyStore.getState().latest).toEqual({ type: DiscoveryType.Wombat, serial: (first?.serial ?? 0) + 1 });
	});

	it("saves only the counts and when the last bus shelter was found", () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Echidna);

		expect(saved()).toEqual({ counts: { [DiscoveryType.Echidna]: 1 }, shelterFoundAt: null });
	});

	it("notes how many discoveries had been revealed when a bus shelter was, keeping it through later reveals", () => {
		const { record } = useDiscoveryTallyStore.getState();
		record(DiscoveryType.Kangaroo);
		record(DiscoveryType.Koala);

		record(DiscoveryType.BogongMoths);
		record(DiscoveryType.Wombat);

		expect(useDiscoveryTallyStore.getState().shelterFoundAt).toBe(3);
	});

	it("restores when the last bus shelter was found, and none for a value that is not a count", async () => {
		const restored = async (shelterFoundAt: unknown): Promise<number | null> => {
			const state = { counts: { [DiscoveryType.Koala]: 4 }, shelterFoundAt };
			localStorage.setItem(discoveryTallyStorage.key, JSON.stringify({ state, version: discoveryTallyStorage.version }));
			await useDiscoveryTallyStore.persist.rehydrate();
			return useDiscoveryTallyStore.getState().shelterFoundAt;
		};

		expect([await restored(3), await restored(-1), await restored("3"), await restored(undefined)]).toEqual([3, null, null, null]);
	});

	it("restores saved counts, dropping unknown types and invalid counts and capping large ones", async () => {
		const counts = {
			[DiscoveryType.Koala]: 4,
			[DiscoveryType.Possum]: 10_000_000,
			retired: 3,
			[DiscoveryType.Tent]: -1,
			[DiscoveryType.Hiker]: 1.5,
			[DiscoveryType.Goanna]: "7",
		};
		localStorage.setItem(discoveryTallyStorage.key, JSON.stringify({ state: { counts }, version: discoveryTallyStorage.version }));

		await useDiscoveryTallyStore.persist.rehydrate();

		expect(useDiscoveryTallyStore.getState().counts).toEqual({ [DiscoveryType.Koala]: 4, [DiscoveryType.Possum]: maxDiscoveryCount });
	});

	it("ignores saved state of the wrong shape", async () => {
		localStorage.setItem(
			discoveryTallyStorage.key,
			JSON.stringify({ state: { counts: [1, 2] }, version: discoveryTallyStorage.version }),
		);

		await useDiscoveryTallyStore.persist.rehydrate();

		expect(useDiscoveryTallyStore.getState().counts).toEqual({});
	});

	it("stops counting at the cap", async () => {
		localStorage.setItem(
			discoveryTallyStorage.key,
			JSON.stringify({ state: { counts: { [DiscoveryType.Lyrebird]: maxDiscoveryCount } }, version: discoveryTallyStorage.version }),
		);
		await useDiscoveryTallyStore.persist.rehydrate();

		useDiscoveryTallyStore.getState().record(DiscoveryType.Lyrebird);

		expect(useDiscoveryTallyStore.getState().counts[DiscoveryType.Lyrebird]).toBe(maxDiscoveryCount);
	});

	it("keeps the discoveries another tab counted when this tab counts one", () => {
		localStorage.setItem(
			discoveryTallyStorage.key,
			JSON.stringify({ state: { counts: { [DiscoveryType.Koala]: 2 } }, version: discoveryTallyStorage.version }),
		);
		window.dispatchEvent(new StorageEvent("storage", { key: discoveryTallyStorage.key }));

		useDiscoveryTallyStore.getState().record(DiscoveryType.Wombat);

		expect(saved()).toEqual({ counts: { [DiscoveryType.Koala]: 2, [DiscoveryType.Wombat]: 1 }, shelterFoundAt: null });
	});

	it("forgets its counts when another tab removes the saved key", () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Koala);
		localStorage.removeItem(discoveryTallyStorage.key);

		window.dispatchEvent(new StorageEvent("storage", { key: discoveryTallyStorage.key }));

		expect(useDiscoveryTallyStore.getState().counts).toEqual({});
	});

	it("does not save the forgotten counts again with its next reveal", () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Koala);
		localStorage.removeItem(discoveryTallyStorage.key);
		window.dispatchEvent(new StorageEvent("storage", { key: discoveryTallyStorage.key }));

		useDiscoveryTallyStore.getState().record(DiscoveryType.Wombat);

		expect(saved()).toEqual({ counts: { [DiscoveryType.Wombat]: 1 }, shelterFoundAt: null });
	});

	it("forgets every count and removes the saved key when cleared", () => {
		useDiscoveryTallyStore.getState().record(DiscoveryType.Cockatoo);

		useDiscoveryTallyStore.getState().clear();

		expect(useDiscoveryTallyStore.getState().counts).toEqual({});
		expect(useDiscoveryTallyStore.getState().latest).toBeNull();
		expect(localStorage.getItem(discoveryTallyStorage.key)).toBeNull();
	});

	it("keeps counting when storage throws", async () => {
		vi.stubGlobal("localStorage", throwingStorage());

		await useDiscoveryTallyStore.persist.rehydrate();
		useDiscoveryTallyStore.getState().record(DiscoveryType.SugarGlider);

		expect(useDiscoveryTallyStore.getState().counts).toEqual({ [DiscoveryType.SugarGlider]: 1 });
	});
});
