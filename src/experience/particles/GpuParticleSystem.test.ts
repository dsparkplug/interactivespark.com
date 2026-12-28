import type { WebGPURenderer } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { flushPromises } from "../../test/flushPromises";
import { SparkField } from "../materials/SparkField";
import { GpuParticleSystem } from "./GpuParticleSystem";

function fakeRenderer(start: () => Promise<void>): { renderer: WebGPURenderer; compute: ReturnType<typeof vi.fn> } {
	const compute = vi.fn();
	const renderer = { computeAsync: start, compute } as unknown as WebGPURenderer;
	return { renderer, compute };
}

describe("GpuParticleSystem", () => {
	it("simulates the particles once their starting positions are set", async () => {
		const particles = new GpuParticleSystem(8, new SparkField());
		const { renderer, compute } = fakeRenderer(() => Promise.resolve());

		particles.step(renderer);
		await flushPromises();
		particles.step(renderer);

		expect(compute).toHaveBeenCalledTimes(1);
		expect(particles.sprite.visible).toBe(true);
	});

	it("hides the particles and warns when their starting positions cannot be set", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const particles = new GpuParticleSystem(8, new SparkField());
		const { renderer, compute } = fakeRenderer(() => Promise.reject(new Error("The device was lost.")));

		particles.step(renderer);
		await flushPromises();
		particles.step(renderer);

		expect(compute).not.toHaveBeenCalled();
		expect(particles.sprite.visible).toBe(false);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining("ambient particles"), expect.any(Error));
	});
});
