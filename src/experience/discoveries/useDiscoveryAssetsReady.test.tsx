import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { bareForestParams } from "../../test/bareForestParams";
import { flushPromises } from "../../test/flushPromises";
import { boxModel } from "../../test/gltf";
import { createRuntime } from "../scene/createRuntime";
import { ExperienceContext, type ExperienceRuntime } from "../scene/ExperienceContext";
import { ModelName } from "../types/Assets";
import { DiscoveryType } from "../types/Discovery";
import { useDiscoveryAssetsReady } from "./useDiscoveryAssetsReady";

const types = [DiscoveryType.Kangaroo, DiscoveryType.Hiker];

function runtimeWithoutFemaleHiker(): ExperienceRuntime {
	const runtime = createRuntime(bareForestParams("?seed=7&test"), false);
	vi.spyOn(runtime.assets, "model").mockImplementation((name) => name === ModelName.FemaleHiker
		? Promise.reject(new Error("missing"))
		: Promise.resolve(boxModel()));
	return runtime;
}

function wrapperFor(runtime: ExperienceRuntime): (props: { children: ReactNode }) => ReactNode {
	return ({ children }) => <ExperienceContext value={runtime}>{children}</ExperienceContext>;
}

describe("useDiscoveryAssetsReady", () => {
	it("reports every variant whose model loaded and leaves out the one that failed", async () => {
		const onReady = vi.fn();

		renderHook(() => useDiscoveryAssetsReady(types, onReady), { wrapper: wrapperFor(runtimeWithoutFemaleHiker()) });

		await waitFor(() => expect(onReady).toHaveBeenCalledTimes(2));
		expect(onReady).toHaveBeenCalledWith(DiscoveryType.Kangaroo, 0);
		expect(onReady).toHaveBeenCalledWith(DiscoveryType.Hiker, 0);
		expect(onReady).not.toHaveBeenCalledWith(DiscoveryType.Hiker, 1);
	});

	it("reports nothing that loads after it unmounts", async () => {
		const runtime = runtimeWithoutFemaleHiker();
		const onReady = vi.fn();
		const view = renderHook(() => useDiscoveryAssetsReady(types, onReady), { wrapper: wrapperFor(runtime) });

		view.unmount();
		await flushPromises();

		expect(onReady).not.toHaveBeenCalled();
	});
});
