import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
	BufferGeometry,
	LinearMipmapLinearFilter,
	LinearSRGBColorSpace,
	Material,
	Mesh,
	RepeatWrapping,
	SRGBColorSpace,
	Texture,
} from "three/webgpu";
import { SetupWarning } from "../../types/SetupWarning";
import type { DownloadSettings, QualitySettings } from "../config/schema";
import { type ModelName, TextureMap, TextureSet, type TextureTriple } from "../types/Assets";
import plantAtlas from "./files/textures/plants/plants.json";
import { createTextureLoad, releaseTexture } from "./textureDecoding";

// Imported as URLs so the build gives each file a content hash, which the immutable cache on /assets relies on.
const assetUrls = import.meta.glob<string>("./files/**/*.{glb,webp}", { query: "?url", import: "default", eager: true });
const anisotropy = 8;
const millisecondsPerSecond = 1000;
// The built versions of the plant atlas, by the width of their cells. Low quality leaves out the largest.
const plantCells = [512, 256, 128, 64, 32];
const fullTextureSize = 1024;

type TextureSize = QualitySettings["textureSize"];
type Downloads = () => Readonly<DownloadSettings>;

function textureKey(size: TextureSize, set: TextureSet, map: TextureMap): string {
	return `${size}/${set}/${map}`;
}

function textureSetKey(size: TextureSize, set: TextureSet): string {
	return `${size}/${set}`;
}

// Loads the photographic textures and models for one mounted experience, at a resolution suited to the quality
// level. The loading screen waits for what is pending, up to a time limit. After that, materials start procedural and
// switch over when their textures arrive, and a discovery is placed only once its models have arrived. A download that
// fails is tried again after a delay, up to downloads.retries times, and then forgotten, so a later request starts over.
export class AssetLibrary {
	private _textureSize: TextureSize;
	private _downloads: Downloads;
	private readonly _loadTexture = createTextureLoad();
	private readonly _loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	// Keyed by size as well, so a restart at another size keeps the models and loads its own textures.
	private readonly _textures = new Map<string, Promise<Texture>>();
	private readonly _loadedTextures = new Map<string, Texture>();
	private readonly _textureSets = new Map<string, Promise<TextureTriple>>();
	private readonly _loadedTextureSets = new Map<string, TextureTriple>();
	private readonly _models = new Map<ModelName, Promise<GLTF>>();
	private readonly _loadedModels = new Map<ModelName, GLTF>();
	private readonly _images = new Map<string, Promise<HTMLImageElement>>();
	private _release: ReturnType<typeof setTimeout> | null = null;
	private _requested = 0;
	private _settled = 0;

	constructor(textureSize: TextureSize, downloads: Downloads) {
		this._textureSize = textureSize;
		this._downloads = downloads;
	}

	get textureSize(): TextureSize {
		return this._textureSize;
	}

	// Later requests load textures at this size and retry with the new forest's settings. The other sizes' textures are
	// released when the next forest holds the library, by which time the forest that drew them has left the scene.
	useSettings(textureSize: TextureSize, downloads: Downloads): void {
		this._textureSize = textureSize;
		this._downloads = downloads;
	}

	// Downloads requested but not yet finished, whether they succeed or fail.
	get pending(): number {
		return this._requested - this._settled;
	}

	get progress(): number {
		return this._requested === 0 ? 0 : this._settled / this._requested;
	}

	texture(set: TextureSet, map: TextureMap): Promise<Texture> {
		const key = textureKey(this._textureSize, set, map);
		const path = `textures/${set}/${map}-${this._textureSize}.webp`;
		return this.cached(this._textures, key, (current) => this.download(path, this._loadTexture, current), (texture, current) => {
			texture.colorSpace = map === TextureMap.Colour ? SRGBColorSpace : LinearSRGBColorSpace;
			texture.wrapS = RepeatWrapping;
			texture.wrapT = RepeatWrapping;
			texture.anisotropy = anisotropy;
			if (current)
				this._loadedTextures.set(key, texture);
			else
				releaseTexture(texture);
		});
	}

	// The one warning for a set that fails, however many consumers wait for it.
	textureSet(set: TextureSet): Promise<TextureTriple> {
		const key = textureSetKey(this._textureSize, set);
		const load = (): Promise<TextureTriple> => {
			const loading = Promise.all([
				this.texture(set, TextureMap.Colour),
				this.texture(set, TextureMap.Normal),
				this.texture(set, TextureMap.Arm),
			]);
			loading.catch((error: unknown) => console.warn(`${SetupWarning.FailedToLoad} the ${set} textures; they are shaded procedurally.`, error));
			return loading;
		};
		return this.cached(this._textureSets, key, load, (triple, current) => {
			if (current)
				this._loadedTextureSets.set(key, triple);
		});
	}

	loadedTextureSet(set: TextureSet): TextureTriple | undefined {
		return this._loadedTextureSets.get(textureSetKey(this._textureSize, set));
	}

	// The build makes the atlas's mipmaps, so that each plant keeps its cover and its margin at every size.
	plants(): Promise<Texture> {
		const key = `${this._textureSize}/plants`;
		const widest = plantAtlas.cellSize * this._textureSize / fullTextureSize;
		const load = async (current: () => boolean): Promise<Texture> => {
			const paths = plantCells.filter((cell) => cell <= widest).map((cell) => `textures/plants/${cell}.webp`);
			const versions = await allOrRelease(paths.map((path) => this.download(path, this._loadTexture, current)));
			const [texture] = versions;
			if (!texture)
				throw new Error("The plant atlas has no versions.");

			// three uploads any image as a mipmap, but its types allow only a canvas.
			texture.mipmaps = versions.map((version) => version.image as HTMLCanvasElement);
			return texture;
		};
		return this.cached(this._textures, key, load, (texture, current) => {
			texture.colorSpace = SRGBColorSpace;
			texture.minFilter = LinearMipmapLinearFilter;
			texture.generateMipmaps = false;
			if (current)
				this._loadedTextures.set(key, texture);
			else
				releaseTexture(texture);
		});
	}

	blades(): Promise<HTMLImageElement> {
		const load = (url: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
			const image = new Image();
			image.onload = () => resolve(image);
			image.onerror = () => reject(new Error("The grass blade atlas failed to load."));
			image.src = url;
		});
		return this.cached(this._images, "blades", (current) => this.download("textures/blades.webp", load, current), () => undefined);
	}

	model(name: ModelName): Promise<GLTF> {
		const load = (current: () => boolean): Promise<GLTF> =>
			this.download(`models/${name}.glb`, (url) => this._loader.loadAsync(url), current);
		return this.cached(this._models, name, load, (gltf, current) => {
			if (current)
				this._loadedModels.set(name, gltf);
			else
				disposeModel(gltf);
		});
	}

	loadedModel(name: ModelName): GLTF | undefined {
		return this._loadedModels.get(name);
	}

	// Requested ahead of the models so the textures the first view needs are not queued behind them. The library warns
	// about a texture set that fails, and each consumer about anything else.
	preloadTextures(): void {
		for (const set of Object.values(TextureSet))
			this.textureSet(set).catch(() => undefined);
		this.blades().catch(() => undefined);
		this.plants().catch(() => undefined);
	}

	preload(models: readonly ModelName[]): void {
		for (const name of models)
			this.model(name).catch((error: unknown) => console.warn(`${SetupWarning.FailedToLoad} model ${name}.`, error));
	}

	// React's strict mode runs an effect's cleanup and then the effect again on the same library, so releasing waits
	// a moment and holding again cancels it. Disposing straight away would throw away models still in use.
	hold(): void {
		if (this._release !== null)
			clearTimeout(this._release);
		this._release = null;
		this.releaseTextures((key) => !key.startsWith(`${this._textureSize}/`));
	}

	release(): void {
		this.hold();
		this._release = setTimeout(() => this.dispose(), 0);
	}

	// Leaves the library empty and ready to load again, as RENDERING.md asks of anything disposed in an effect cleanup.
	dispose(): void {
		this.releaseTextures(() => true);
		this._images.clear();
		this._models.clear();
		for (const gltf of this._loadedModels.values())
			disposeModel(gltf);
		this._loadedModels.clear();
	}

	// A request already made is shared. The request is current while it is the cached one, which it is not once the
	// library has let it go, so a late arrival can be released and a retry skipped. A request that fails is forgotten.
	private cached<K, T>(
		entries: Map<K, Promise<T>>,
		key: K,
		load: (current: () => boolean) => Promise<T>,
		keep: (value: T, current: boolean) => void,
	): Promise<T> {
		const existing = entries.get(key);
		if (existing)
			return existing;

		const current = (): boolean => entries.get(key) === pending;
		const pending: Promise<T> = this.count(load(current).then((value) => {
			keep(value, current());
			return value;
		}));
		entries.set(key, pending);
		pending.catch(() => {
			if (entries.get(key) === pending)
				entries.delete(key);
		});
		return pending;
	}

	// A missing file is not retried, since it is missing from the build rather than from the network. Each wait is twice
	// the one before, so a short drop in the connection is ridden out without hammering a server that is struggling.
	private async download<T>(path: string, load: (url: string) => Promise<T>, current: () => boolean): Promise<T> {
		const url = assetUrls[`./files/${path}`];
		if (url === undefined)
			throw new Error(`The asset ${path} is not part of the build.`);

		for (let attempt = 0; ; attempt++) {
			try {
				return await load(url);
			} catch (error) {
				const { retries, retryDelay } = this._downloads();
				if (attempt >= retries || !current())
					throw error;

				await new Promise((resolve) => setTimeout(resolve, retryDelay * 2 ** attempt * millisecondsPerSecond));
				if (!current())
					throw error;
			}
		}
	}

	private releaseTextures(matches: (key: string) => boolean): void {
		for (const entries of [this._textures, this._textureSets, this._loadedTextureSets]) {
			for (const key of entries.keys()) {
				if (matches(key))
					entries.delete(key);
			}
		}
		for (const [key, texture] of this._loadedTextures) {
			if (!matches(key))
				continue;

			releaseTexture(texture);
			this._loadedTextures.delete(key);
		}
	}

	private count<T>(pending: Promise<T>): Promise<T> {
		this._requested++;
		const settle = (): void => {
			this._settled++;
		};
		pending.then(settle, settle);
		return pending;
	}
}

// Waits for every texture, so that when one fails the others are released however late they arrive.
async function allOrRelease(loading: readonly Promise<Texture>[]): Promise<Texture[]> {
	const results = await Promise.allSettled(loading);
	const failed = results.find((result) => result.status === "rejected");
	const textures = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
	if (!failed)
		return textures;

	textures.forEach(releaseTexture);
	throw failed.reason;
}

// A model's geometry and textures reach the GPU once any copy of it is drawn, and discovery models are all drawn
// once while their shaders are compiled, so they are released with the experience.
function disposeModel(gltf: GLTF): void {
	gltf.scene.traverse((object) => {
		if (!(object instanceof Mesh))
			return;

		// Narrowing by instanceof leaves a Mesh's and a Texture's type parameters as any, which the lint refuses, so the
		// fields are read as unknown and checked, and a texture is cast to its default parameters.
		const geometry: unknown = object.geometry;
		if (geometry instanceof BufferGeometry)
			geometry.dispose();
		const materials: unknown[] = Array.isArray(object.material) ? object.material : [object.material];
		for (const material of materials) {
			if (!(material instanceof Material))
				continue;

			for (const value of Object.values(material) as unknown[]) {
				if (value instanceof Texture)
					releaseTexture(value as Texture);
			}
			material.dispose();
		}
	});
}
