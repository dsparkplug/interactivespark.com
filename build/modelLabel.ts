import { existsSync } from "node:fs";
import path from "node:path";

export interface GlbAsset {
	generator?: string;
	extras?: Record<string, unknown>;
}

// Added to a Tripo model's asset.extras. The source type is the IPTC's term for media made by a generative model.
export const tripoLabel = {
	label: "AI-generated with Tripo",
	digitalSourceType: "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia",
};

// A GLB's 12-byte header is followed by its JSON chunk: the length of the text, the chunk's type, then the text.
const jsonLengthOffset = 12;
const jsonOffset = 20;

export function glbJson(file: Buffer): unknown {
	return JSON.parse(file.toString("utf8", jsonOffset, jsonOffset + file.readUInt32LE(jsonLengthOffset)));
}

// Reads the file directly because glTF-Transform replaces the generator with its own name as it loads a model.
export function glbAsset(file: Buffer): GlbAsset {
	return (glbJson(file) as { asset: GlbAsset }).asset;
}

export function isTripoExport(file: Buffer): boolean {
	return /tripo/i.test(glbAsset(file).generator ?? "");
}

// The rig script's output names Blender as its generator, so a rigged model's origin is the export it was rigged from.
export function originalModel(source: string, name: string): string {
	const rigged = path.join(source, "rigging", `${name}.glb`);
	return existsSync(rigged) ? rigged : path.join(source, "models", `${name}.glb`);
}
