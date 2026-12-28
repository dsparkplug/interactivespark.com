import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture, TextureLoader } from "three/webgpu";
import { describe, expect, it, vi } from "vitest";
import { gltfOf } from "../../test/gltf";
import { type DownloadSettings, textureSizes } from "../config/schema";
import { ModelName, TextureMap, TextureSet } from "../types/Assets";
import { AssetLibrary } from "./AssetLibrary";

const noRetries = (): DownloadSettings => ({ retries: 0, retryDelay: 0 });
const twoRetries = (): DownloadSettings => ({ retries: 2, retryDelay: 1 });

interface Deferred<T> {
	promise: Promise<T>;
	resolve: (value: T) => void;
	reject: (error: Error) => void;
}

function deferred<T>(): Deferred<T> {
	let resolve: (value: T) => void = () => undefined;
	let reject: (error: Error) => void = () => undefined;
	const promise = new Promise<T>((done, fail) => {
		resolve = done;
		reject = fail;
	});
	return { promise, resolve, reject };
}

function fakeModel(): { gltf: GLTF; geometry: BoxGeometry } {
	const geometry = new BoxGeometry();
	const scene = new Group();
	scene.add(new Mesh(geometry, new MeshBasicMaterial()));
	return { gltf: gltfOf(scene), geometry };
}

function stubModelDownload(): Deferred<GLTF> {
	const download = deferred<GLTF>();
	vi.spyOn(GLTFLoader.prototype, "loadAsync").mockReturnValue(download.promise);
	return download;
}

describe("AssetLibrary", () => {
	it("counts a failed download as finished, so loading can complete", async () => {
		const download = stubModelDownload();
		const library = new AssetLibrary(512, noRetries);
		const loading = library.model(ModelName.Kangaroo);
		const pendingWhileLoading = library.pending;

		download.reject(new Error("offline"));
		await expect(loading).rejects.toThrow("offline");

		expect(pendingWhileLoading).toBe(1);
		expect(library.pending).toBe(0);
		expect(library.progress).toBe(1);
		expect(library.loadedModel(ModelName.Kangaroo)).toBeUndefined();
	});

	it("disposes a model that arrives after the library was disposed", async () => {
		const download = stubModelDownload();
		const { gltf, geometry } = fakeModel();
		const disposed = vi.spyOn(geometry, "dispose");
		const library = new AssetLibrary(512, noRetries);
		const loading = library.model(ModelName.Kangaroo);

		library.dispose();
		download.resolve(gltf);
		await loading;

		expect(disposed).toHaveBeenCalled();
		expect(library.loadedModel(ModelName.Kangaroo)).toBeUndefined();
	});

	it("keeps its models when released and held again straight away, as React's strict mode does", async () => {
		vi.useFakeTimers();
		const download = stubModelDownload();
		const { gltf, geometry } = fakeModel();
		const disposed = vi.spyOn(geometry, "dispose");
		const library = new AssetLibrary(512, noRetries);
		const loading = library.model(ModelName.Kangaroo);
		download.resolve(gltf);
		await loading;

		library.release();
		library.hold();
		vi.runAllTimers();

		expect(disposed).not.toHaveBeenCalled();
		expect(library.loadedModel(ModelName.Kangaroo)).toBe(gltf);
	});

	it("disposes its models once released for good", async () => {
		vi.useFakeTimers();
		const download = stubModelDownload();
		const { gltf, geometry } = fakeModel();
		const disposed = vi.spyOn(geometry, "dispose");
		const library = new AssetLibrary(512, noRetries);
		const loading = library.model(ModelName.Kangaroo);
		download.resolve(gltf);
		await loading;

		library.release();
		vi.runAllTimers();

		expect(disposed).toHaveBeenCalled();
		expect(library.loadedModel(ModelName.Kangaroo)).toBeUndefined();
	});

	it("releases a texture that arrives after the library was disposed", async () => {
		const download = deferred<Texture<HTMLImageElement>>();
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockReturnValue(download.promise);
		const texture = new Texture<HTMLImageElement>();
		const disposed = vi.spyOn(texture, "dispose");
		const library = new AssetLibrary(512, noRetries);
		const loading = library.texture(TextureSet.RoughBark, TextureMap.Colour);

		library.dispose();
		download.resolve(texture);
		await loading;

		expect(disposed).toHaveBeenCalled();
	});

	it.each([
		[1024, 5],
		[512, 4],
	] as const)("loads the plant atlas at %i with its built mipmaps, largest first", async (textureSize, versions) => {
		const loadAsync = vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation((url) =>
			Promise.resolve(new Texture<HTMLImageElement>({ src: url } as HTMLImageElement)));
		const library = new AssetLibrary(textureSize, noRetries);

		const texture = await library.plants();

		const largest = textureSize === 1024 ? "512" : "256";
		expect(loadAsync).toHaveBeenCalledTimes(versions);
		expect(texture.mipmaps).toHaveLength(versions);
		expect(texture.mipmaps[0]).toBe(texture.image);
		expect((texture.image as HTMLImageElement).src).toContain(`${largest}.webp`);
		expect(texture.generateMipmaps).toBe(false);
	});

	it("releases the plant atlas's other versions when one fails, however late they arrive", async () => {
		const late = deferred<Texture<HTMLImageElement>>();
		const texture = new Texture<HTMLImageElement>();
		const disposed = vi.spyOn(texture, "dispose");
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockReturnValue(late.promise).mockRejectedValueOnce(new Error("offline"));
		const library = new AssetLibrary(512, noRetries);
		const loading = library.plants();

		late.resolve(texture);

		await expect(loading).rejects.toThrow("offline");
		expect(disposed).toHaveBeenCalled();
	});

	it("keeps a model requested after a dispose, while one from before it is disposed on arrival", async () => {
		const before = deferred<GLTF>();
		const after = deferred<GLTF>();
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockReturnValueOnce(before.promise).mockReturnValueOnce(after.promise);
		const stale = fakeModel();
		const fresh = fakeModel();
		const staleDisposed = vi.spyOn(stale.geometry, "dispose");
		const freshDisposed = vi.spyOn(fresh.geometry, "dispose");
		const library = new AssetLibrary(512, noRetries);
		const first = library.model(ModelName.Kangaroo);
		library.dispose();
		library.hold();
		const second = library.model(ModelName.Kangaroo);

		before.resolve(stale.gltf);
		after.resolve(fresh.gltf);
		await Promise.all([first, second]);

		expect(staleDisposed).toHaveBeenCalled();
		expect(freshDisposed).not.toHaveBeenCalled();
		expect(library.loadedModel(ModelName.Kangaroo)).toBe(fresh.gltf);
	});

	it("loads a texture again after a dispose rather than serving the released one", async () => {
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(512, noRetries);
		const released = await library.texture(TextureSet.RoughBark, TextureMap.Colour);
		library.dispose();

		const reloaded = await library.texture(TextureSet.RoughBark, TextureMap.Colour);

		expect(reloaded).not.toBe(released);
	});

	it("does not record a texture set that arrives after a dispose", async () => {
		const download = deferred<Texture<HTMLImageElement>>();
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockReturnValue(download.promise);
		const library = new AssetLibrary(512, noRetries);
		const loading = library.textureSet(TextureSet.RoughBark);

		library.dispose();
		download.resolve(new Texture<HTMLImageElement>());
		await loading;

		expect(library.loadedTextureSet(TextureSet.RoughBark)).toBeUndefined();
	});

	it("keeps its models and loads its own textures at another texture size", async () => {
		const loadAsync = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(fakeModel().gltf);
		const loadTexture = vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(1024, noRetries);
		const gltf = await library.model(ModelName.Kangaroo);
		const large = await library.texture(TextureSet.RoughBark, TextureMap.Colour);

		library.useSettings(512, noRetries);
		const small = await library.texture(TextureSet.RoughBark, TextureMap.Colour);

		await expect(library.model(ModelName.Kangaroo)).resolves.toBe(gltf);
		expect(loadAsync).toHaveBeenCalledOnce();
		expect(small).not.toBe(large);
		expect(loadTexture.mock.calls.map(([url]) => url.includes("-512."))).toEqual([false, true]);
	});

	it("releases the old size's textures once held again, and keeps the new size's", async () => {
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(1024, noRetries);
		library.hold();
		const large = await library.textureSet(TextureSet.RoughBark);
		const largeDisposed = vi.spyOn(large[0], "dispose");
		library.useSettings(512, noRetries);
		const small = await library.textureSet(TextureSet.RoughBark);
		const smallDisposed = vi.spyOn(small[0], "dispose");

		const disposedBeforeHold = largeDisposed.mock.calls.length;
		library.release();
		library.hold();

		expect(disposedBeforeHold).toBe(0);
		expect(largeDisposed).toHaveBeenCalled();
		expect(smallDisposed).not.toHaveBeenCalled();
		expect(library.loadedTextureSet(TextureSet.RoughBark)).toBe(small);
	});

	it("tries a failed model again on the next request", async () => {
		const { gltf } = fakeModel();
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(gltf);
		const library = new AssetLibrary(512, noRetries);
		await expect(library.model(ModelName.Kangaroo)).rejects.toThrow("offline");

		const retried = await library.model(ModelName.Kangaroo);

		expect(retried).toBe(gltf);
		expect(library.loadedModel(ModelName.Kangaroo)).toBe(gltf);
	});

	it("tries a failed texture set again on the next request, warning once for each failure", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		vi.spyOn(TextureLoader.prototype, "loadAsync")
			.mockRejectedValueOnce(new Error("offline"))
			.mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(512, noRetries);
		const consumers = [library.textureSet(TextureSet.Sandstone), library.textureSet(TextureSet.Sandstone)];
		await Promise.allSettled(consumers);

		const retried = await library.textureSet(TextureSet.Sandstone);

		await Promise.all(consumers.map((consumer) => expect(consumer).rejects.toThrow("offline")));
		expect(warn).toHaveBeenCalledOnce();
		expect(library.loadedTextureSet(TextureSet.Sandstone)).toBe(retried);
	});

	it("tries a failed download again after waits that double each time", async () => {
		vi.useFakeTimers();
		const { gltf } = fakeModel();
		const loadAsync = vi.spyOn(GLTFLoader.prototype, "loadAsync")
			.mockRejectedValueOnce(new Error("offline"))
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValueOnce(gltf);
		const library = new AssetLibrary(512, twoRetries);
		const loading = library.model(ModelName.Kangaroo);

		const calls: number[] = [];
		for (const wait of [0, 999, 1, 1999, 1]) {
			await vi.advanceTimersByTimeAsync(wait);
			calls.push(loadAsync.mock.calls.length);
		}

		expect(calls).toEqual([1, 1, 2, 2, 3]);
		await expect(loading).resolves.toBe(gltf);
		expect(library.pending).toBe(0);
		expect(library.loadedModel(ModelName.Kangaroo)).toBe(gltf);
	});

	it("rejects once its retries are used up, so loading can complete", async () => {
		vi.useFakeTimers();
		const loadAsync = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
		const library = new AssetLibrary(512, twoRetries);
		const loading = library.model(ModelName.Kangaroo);
		const outcome = loading.catch((error: unknown) => error);

		await vi.advanceTimersByTimeAsync(3000);

		expect(await outcome).toEqual(new Error("offline"));
		expect(loadAsync).toHaveBeenCalledTimes(3);
		expect(library.pending).toBe(0);
	});

	it("reads its retry settings when a download fails, so a new forest's settings apply", async () => {
		vi.useFakeTimers();
		const loadAsync = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
		const library = new AssetLibrary(512, twoRetries);
		library.useSettings(512, noRetries);

		await expect(library.model(ModelName.Kangaroo)).rejects.toThrow("offline");

		expect(loadAsync).toHaveBeenCalledOnce();
	});

	it("does not try again once the library has let the request go", async () => {
		vi.useFakeTimers();
		const loadAsync = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
		const library = new AssetLibrary(512, twoRetries);
		const loading = library.model(ModelName.Kangaroo);
		const outcome = loading.catch((error: unknown) => error);
		await vi.advanceTimersByTimeAsync(0);

		library.dispose();
		await vi.advanceTimersByTimeAsync(3000);

		expect(await outcome).toEqual(new Error("offline"));
		expect(loadAsync).toHaveBeenCalledOnce();
	});

	it("tries each texture of a failed set again rather than the whole set, warning once", async () => {
		vi.useFakeTimers();
		const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
		const loadTexture = vi.spyOn(TextureLoader.prototype, "loadAsync")
			.mockRejectedValueOnce(new Error("offline"))
			.mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(512, twoRetries);
		const loading = library.textureSet(TextureSet.Sandstone);

		await vi.advanceTimersByTimeAsync(1000);

		await expect(loading).resolves.toHaveLength(3);
		expect(loadTexture).toHaveBeenCalledTimes(4);
		expect(warn).not.toHaveBeenCalled();
	});

	it("rejects at once, without waiting to retry, when a texture size was not built", async () => {
		vi.useFakeTimers();
		// @ts-expect-error The type rules out an unbuilt size, so this stands in for one that slips past it.
		const library = new AssetLibrary(768, twoRetries);

		const loading = library.texture(TextureSet.SmoothBark, TextureMap.Colour);

		await expect(loading).rejects.toThrow("not part of the build");
		expect(library.pending).toBe(0);
	});

	it("finds a built file for every model", async () => {
		vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(() => Promise.resolve(fakeModel().gltf));
		const library = new AssetLibrary(textureSizes[0], noRetries);

		const loading = Object.values(ModelName).map((name) => library.model(name));

		await expect(Promise.all(loading)).resolves.toHaveLength(Object.values(ModelName).length);
	});

	it.each(textureSizes)("finds every texture at the %i size the settings accept", async (size) => {
		vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(() => Promise.resolve(new Texture()));
		const library = new AssetLibrary(size, noRetries);

		const loading = Object.values(TextureSet).map((set) => library.textureSet(set));

		await expect(Promise.all(loading)).resolves.toHaveLength(Object.values(TextureSet).length);
	});
});
