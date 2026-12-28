import { ImageBitmapLoader, Texture, TextureLoader } from "three/webgpu";

export type TextureLoad = (url: string) => Promise<Texture>;

// Older Safari and Firefox ignore some image bitmap options, which would colour-convert normal maps, so they keep the
// image loader. This is the rule three's GLTFLoader uses.
function bitmapsDecodeFaithfully(): boolean {
	if (typeof createImageBitmap === "undefined")
		return false;

	const userAgent = navigator.userAgent;
	const safari = /^((?!chrome|android).)*safari/i.test(userAgent);
	const safariVersion = Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0);
	const firefoxVersion = Number(/Firefox\/(\d+)\./.exec(userAgent)?.[1] ?? 0);
	return !(safari && safariVersion < 17) && !(firefoxVersion > 0 && firefoxVersion < 98);
}

// Image bitmaps are decoded off the main thread. They are flipped as they decode, because WebGL ignores a texture's
// flipY for bitmaps, and left in their stored colours, so normal and roughness data are not altered.
export function createTextureLoad(): TextureLoad {
	if (!bitmapsDecodeFaithfully()) {
		const loader = new TextureLoader();
		return (url) => loader.loadAsync(url);
	}

	const loader = new ImageBitmapLoader().setOptions({
		imageOrientation: "flipY",
		premultiplyAlpha: "none",
		colorSpaceConversion: "none",
	});
	return async (url) => {
		const bitmap = await loader.loadAsync(url);
		const texture = new Texture(bitmap);
		texture.flipY = false;
		texture.needsUpdate = true;
		return texture;
	};
}

// A texture made from bitmaps holds decoded pixels outside the GPU copy until they are closed.
export function releaseTexture(texture: Texture): void {
	texture.dispose();
	const images: unknown[] = [texture.image, ...texture.mipmaps];
	for (const image of images) {
		if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap)
			image.close();
	}
}
