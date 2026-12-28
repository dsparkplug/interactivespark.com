// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnstileApi } from "@/types/Turnstile";
import type * as Turnstile from "./turnstile";

const api: TurnstileApi = { render: () => "widget", remove: () => undefined };

const scripts = (): HTMLScriptElement[] => [...document.head.querySelectorAll("script")];

// The module keeps the load it has started, so each test imports a fresh copy.
async function freshLoader(): Promise<typeof Turnstile> {
	vi.resetModules();
	return await import("./turnstile");
}

describe("loadTurnstile", () => {
	beforeEach(() => {
		document.head.replaceChildren();
		delete window.turnstile;
		delete window.onTurnstileLoad;
	});

	it("resolves with the API once the script calls back", async () => {
		const { loadTurnstile } = await freshLoader();
		const loading = loadTurnstile();

		window.turnstile = api;
		window.onTurnstileLoad?.();

		await expect(loading).resolves.toBe(api);
	});

	it("rejects and removes the script when it cannot be fetched", async () => {
		const { loadTurnstile } = await freshLoader();
		const loading = loadTurnstile();

		scripts()[0]?.dispatchEvent(new Event("error"));

		await expect(loading).rejects.toThrow("Turnstile failed to load.");
		expect(scripts()).toEqual([]);
	});

	it("rejects when the script never calls back", async () => {
		vi.useFakeTimers();
		const { loadTurnstile, turnstileLoadTimeoutMs } = await freshLoader();
		const loading = loadTurnstile();
		const outcome = expect(loading).rejects.toThrow("Turnstile failed to load.");

		vi.advanceTimersByTime(turnstileLoadTimeoutMs);

		await outcome;
		expect(scripts()).toEqual([]);
	});

	it("starts a new load after one times out, which a late error from the first does not disturb", async () => {
		vi.useFakeTimers();
		const { loadTurnstile, turnstileLoadTimeoutMs } = await freshLoader();
		const first = loadTurnstile().catch(() => undefined);
		const [firstScript] = scripts();
		vi.advanceTimersByTime(turnstileLoadTimeoutMs);
		await first;

		const second = loadTurnstile();
		firstScript?.dispatchEvent(new Event("error"));
		window.turnstile = api;
		window.onTurnstileLoad?.();

		await expect(second).resolves.toBe(api);
		expect(scripts()).toHaveLength(1);
	});
});
