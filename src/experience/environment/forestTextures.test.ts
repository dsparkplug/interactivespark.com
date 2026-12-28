import { DataTexture, Texture } from "three/webgpu";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import { flushPromises } from "../../test/flushPromises";
import { TextureSet, type TextureTriple } from "../types/Assets";
import { type ForestSurfaces, loadForestTextures } from "./forestTextures";

interface Deferred<T> {
	promise: Promise<T>;
	resolve: (value: T) => void;
	reject: (error: Error) => void;
}

function deferred<T>(): Deferred<T> {
	let resolve: (value: T) => void = () => undefined;
	let reject: (error: Error) => void = () => undefined;
	const promise = new Promise<T>((onResolve, onReject) => {
		resolve = onResolve;
		reject = onReject;
	});
	return { promise, resolve, reject };
}

const triple: TextureTriple = [new Texture(), new Texture(), new Texture()];
const blades = {} as HTMLImageElement;

let sets: Record<TextureSet, Deferred<TextureTriple>>;
let bladeLoad: Deferred<HTMLImageElement>;
let scribbleDrawing: Deferred<DataTexture | null>;
let drawScribbles: Mock<(isCancelled: () => boolean) => Promise<DataTexture | null>>;
let surfaces: { [K in keyof ForestSurfaces]: Mock<ForestSurfaces[K]> };

function load(): ReturnType<typeof loadForestTextures> {
	const assets = {
		textureSet: (set: TextureSet) => sets[set].promise,
		blades: () => bladeLoad.promise,
	};
	return loadForestTextures(assets, surfaces, drawScribbles);
}

async function loadBark(): Promise<void> {
	sets[TextureSet.SmoothBark].resolve(triple);
	sets[TextureSet.RoughBark].resolve(triple);
	await flushPromises();
}

beforeEach(() => {
	sets = Object.fromEntries(Object.values(TextureSet).map((set) => [set, deferred<TextureTriple>()])) as typeof sets;
	bladeLoad = deferred();
	scribbleDrawing = deferred();
	drawScribbles = vi.fn(() => scribbleDrawing.promise);
	surfaces = { applyBark: vi.fn(), applySandstone: vi.fn(), applyBlades: vi.fn() };
});

describe("loadForestTextures", () => {
	it("puts the scribbles on the bark once both bark sets have loaded and the scribbles are drawn", async () => {
		const scribbles = new DataTexture();
		const loading = load();

		await loadBark();
		scribbleDrawing.resolve(scribbles);
		await flushPromises();

		expect(surfaces.applyBark).toHaveBeenCalledWith(triple, triple, scribbles);
		expect(loading.pending()).toBe(0);
	});

	it("keeps the loading screen up while the bark loads and the scribbles are drawn", async () => {
		const loading = load();
		const waiting = loading.pending();
		await loadBark();

		expect(waiting).toBe(1);
		expect(loading.pending()).toBe(1);
	});

	it("warns once when the scribbles cannot be drawn, and applies the bark without them", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const loading = load();

		await loadBark();
		scribbleDrawing.reject(new Error("No room"));
		await flushPromises();

		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith("Failed to load the scribbles; the scribbly gums stay without them.", expect.any(Error));
		expect(surfaces.applyBark).toHaveBeenCalledWith(triple, triple, null);
		expect(loading.pending()).toBe(0);
	});

	it("does not draw the scribbles when a bark set fails", async () => {
		const loading = load();

		sets[TextureSet.SmoothBark].resolve(triple);
		sets[TextureSet.RoughBark].reject(new Error("Not found"));
		await flushPromises();

		expect(drawScribbles).not.toHaveBeenCalled();
		expect(loading.pending()).toBe(0);
	});

	it("applies the grass blades and the sandstone while the scribbles are still being drawn", async () => {
		load();

		await loadBark();
		sets[TextureSet.Sandstone].resolve(triple);
		bladeLoad.resolve(blades);
		await flushPromises();

		expect(drawScribbles).toHaveBeenCalledTimes(1);
		expect(surfaces.applyBlades).toHaveBeenCalledWith(blades);
		expect(surfaces.applySandstone).toHaveBeenCalledWith(triple);
	});

	it("applies the grass blades before the bark has loaded", async () => {
		load();

		bladeLoad.resolve(blades);
		await flushPromises();

		expect(surfaces.applyBlades).toHaveBeenCalledWith(blades);
	});

	it("frees scribbles that finish after it is cancelled, and applies nothing", async () => {
		const scribbles = new DataTexture();
		const dispose = vi.spyOn(scribbles, "dispose");
		const loading = load();
		await loadBark();

		loading.cancel();
		scribbleDrawing.resolve(scribbles);
		bladeLoad.resolve(blades);
		await flushPromises();

		expect(dispose).toHaveBeenCalled();
		expect(surfaces.applyBark).not.toHaveBeenCalled();
		expect(surfaces.applyBlades).not.toHaveBeenCalled();
	});
});
