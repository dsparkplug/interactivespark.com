import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ModelName } from "../src/experience/types/Assets.ts";
import { type GlbAsset, glbAsset, isTripoExport, originalModel, tripoLabel } from "./modelLabel.ts";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "assets-source");
// The public repository leaves the source assets out.
const hasSource = existsSync(source);
const shipped = path.join(root, "src", "experience", "assets", "files", "models");

function glb(asset: GlbAsset): Buffer {
	const json = Buffer.from(JSON.stringify({ asset }));
	const header = Buffer.alloc(20);
	header.writeUInt32LE(json.length, 12);
	return Buffer.concat([header, json, Buffer.from("binary chunk")]);
}

function originalIsTripo(name: ModelName): boolean {
	return isTripoExport(readFileSync(originalModel(source, name)));
}

function shippedExtras(name: ModelName): Record<string, unknown> {
	return glbAsset(readFileSync(path.join(shipped, `${name}.glb`))).extras ?? {};
}

describe("isTripoExport", () => {
	it("recognises a file by its generator", () => {
		expect(isTripoExport(glb({ generator: "Tripo" }))).toBe(true);
		expect(isTripoExport(glb({ generator: "Khronos glTF Blender I/O" }))).toBe(false);
		expect(isTripoExport(glb({}))).toBe(false);
	});
});

describe.runIf(hasSource)("originalModel", () => {
	it("is the export a rigged model was made from, and otherwise the model itself", () => {
		expect(originalModel(source, ModelName.Emu)).toBe(path.join(source, "rigging", "emu.glb"));
		expect(originalModel(source, ModelName.Gramophone)).toBe(path.join(source, "models", "gramophone.glb"));
	});
});

// The Sketchfab models keep extras of their own, such as their author and licence.
describe("Shipped models", () => {
	const names = Object.values(ModelName);

	function labelledModels(): ModelName[] {
		return names.filter((name) => shippedExtras(name).label === tripoLabel.label);
	}

	it.runIf(hasSource)("are labelled as AI-generated when Tripo made them, and not otherwise", () => {
		expect(labelledModels()).toEqual(names.filter(originalIsTripo));
	});

	it("carry the whole label on the generated models and none on a Sketchfab one", () => {
		const labelled = labelledModels();

		expect(labelled).toContain(ModelName.Emu);
		expect(labelled).toContain(ModelName.Gramophone);
		expect(labelled).not.toContain(ModelName.Kangaroo);
		for (const name of labelled)
			expect(shippedExtras(name)).toMatchObject(tripoLabel);
	});
});
