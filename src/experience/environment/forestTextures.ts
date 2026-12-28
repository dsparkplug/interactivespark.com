import type { DataTexture } from "three/webgpu";
import { SetupWarning } from "@/types/SetupWarning";
import type { AssetLibrary } from "../assets/AssetLibrary";
import { TextureSet, type TextureTriple } from "../types/Assets";

export interface ForestSurfaces {
	applyBark: (smooth: TextureTriple, rough: TextureTriple, scribbles: DataTexture | null) => void;
	applySandstone: (textures: TextureTriple) => void;
	applyBlades: (blades: HTMLImageElement) => void;
}

export interface ForestTextureLoad {
	// The loading screen waits while this is above 0.
	pending: () => number;
	cancel: () => void;
}

type DrawScribbles = (isCancelled: () => boolean) => Promise<DataTexture | null>;

// Each kind of texture is applied as soon as it is ready, without waiting for the others. The scribbles are drawn only
// once both bark sets have loaded, because the bark cannot use them without both. If they cannot be drawn, the
// photographic bark is applied without them.
export function loadForestTextures(
	assets: Pick<AssetLibrary, "textureSet" | "blades">,
	surfaces: ForestSurfaces,
	drawScribbles: DrawScribbles,
): ForestTextureLoad {
	let cancelled = false;
	let scribbleMap: DataTexture | null = null;
	let drawing = 1;
	const drawOrGoWithout = async (): Promise<DataTexture | null> => {
		try {
			return await drawScribbles(() => cancelled);
		} catch (error) {
			console.warn(`${SetupWarning.FailedToLoad} the scribbles; the scribbly gums stay without them.`, error);
			return null;
		}
	};

	// The library warns about a set that fails, and the material it was for stays procedural.
	void Promise.all([assets.textureSet(TextureSet.SmoothBark), assets.textureSet(TextureSet.RoughBark)])
		.then(async ([smooth, rough]) => {
			scribbleMap = await drawOrGoWithout();
			if (cancelled)
				scribbleMap?.dispose();
			else
				surfaces.applyBark(smooth, rough, scribbleMap);
		}, () => undefined)
		.finally(() => {
			drawing = 0;
		});
	assets.textureSet(TextureSet.Sandstone).then((textures) => {
		if (!cancelled)
			surfaces.applySandstone(textures);
	}, () => undefined);
	assets.blades().then((blades) => {
		if (!cancelled)
			surfaces.applyBlades(blades);
	}, (error: unknown) => console.warn(`${SetupWarning.FailedToLoad} the grass blade textures; the procedural grass and leaves stay.`, error));

	return {
		pending: () => drawing,
		cancel: () => {
			cancelled = true;
			scribbleMap?.dispose();
		},
	};
}
