// Rebuilds a Tripo model's skeleton with Blender: `bun run rig <name>`. Reads Tripo's GLB and zipped FBX exports and
// the bone names from assets-source/rigging/<name>.{glb,zip,json}, and writes assets-source/models/<name>.glb.
// Blender is found through the BLENDER environment variable, then PATH, then its default macOS or Windows install.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";
import { missingFiles } from "../build/assetFolders.ts";
import { sourceEnumValues } from "../build/sourceEnum.ts";

const root = path.resolve(import.meta.dirname, "..");
const rigging = path.join(root, "assets-source", "rigging");
const blenderName = process.platform === "win32" ? "blender.exe" : "blender";
const macApplication = "/Applications/Blender.app/Contents/MacOS/Blender";
const windowsFolder = "C:/Program Files/Blender Foundation";

function findOnPath(): string | null {
	for (const folder of (process.env.PATH ?? "").split(path.delimiter)) {
		const executable = path.join(folder, blenderName);
		if (folder && existsSync(executable))
			return executable;
	}
	return null;
}

function findBlender(): string | null {
	if (process.env.BLENDER)
		return process.env.BLENDER;

	const onPath = findOnPath();
	if (onPath)
		return onPath;
	if (existsSync(macApplication))
		return macApplication;
	if (!existsSync(windowsFolder))
		return null;

	const versions = readdirSync(windowsFolder).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
	for (const version of versions) {
		const executable = path.join(windowsFolder, version, "blender.exe");
		if (existsSync(executable))
			return executable;
	}
	return null;
}

// Tripo's GLB has the right mesh and materials but a corrupt skin, so only the static mesh goes to Blender.
async function writeStaticMesh(input: string, output: string): Promise<void> {
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
	const document = await io.read(input);
	const scene = document.getRoot().listScenes()[0];
	if (!scene)
		throw new Error(`${input} holds no scene.`);

	for (const node of document.getRoot().listNodes()) {
		const mesh = node.getMesh();
		if (!mesh)
			continue;

		// Newer exports wrap the mesh in a turned node, so its world transform is kept as it moves to the root.
		node.setMatrix(node.getWorldMatrix());
		node.setSkin(null);
		scene.addChild(node);
		for (const primitive of mesh.listPrimitives()) {
			primitive.setAttribute("JOINTS_0", null);
			primitive.setAttribute("WEIGHTS_0", null);
		}
	}
	for (const node of document.getRoot().listNodes()) {
		if (!node.getMesh())
			node.dispose();
	}
	for (const skin of document.getRoot().listSkins())
		skin.dispose();
	await document.transform(prune());
	await io.write(output, document);
}

const name = process.argv[2];
if (!name) {
	console.error("Usage: bun run rig <name>");
	process.exit(1);
}
const modelNames = sourceEnumValues(readFileSync(path.join(root, "src", "experience", "types", "Assets.ts"), "utf8"), "ModelName");
if (!modelNames.includes(name)) {
	console.error(`${name} is not in ModelName in src/experience/types/Assets.ts, so bun run assets would not ship it. Check the spelling, or add it there first.`);
	process.exit(1);
}
const missing = missingFiles([".glb", ".zip", ".json"].map((extension) => path.join(rigging, `${name}${extension}`)));
if (missing.length > 0) {
	console.error(`Missing Tripo exports for ${name}:`);
	for (const file of missing)
		console.error(`  ${path.relative(root, file)}`);
	process.exit(1);
}
const blender = findBlender();
if (!blender) {
	console.error("Blender not found. Install it, put blender on PATH, or set BLENDER to its executable.");
	process.exit(1);
}

const temporary = await mkdtemp(path.join(os.tmpdir(), "rig-"));
try {
	const staticMesh = path.join(temporary, `${name}.glb`);
	await writeStaticMesh(path.join(rigging, `${name}.glb`), staticMesh);
	const args = [
		"--background",
		"--factory-startup",
		"--python-exit-code", "1",
		"--python", path.join(root, "scripts", "rig-model.py"),
		"--",
		staticMesh,
		path.join(rigging, `${name}.zip`),
		path.join(rigging, `${name}.json`),
		path.join(root, "assets-source", "models", `${name}.glb`),
	];
	const result = spawnSync(blender, args, { stdio: "inherit" });
	if (result.error) {
		console.error(`Could not run Blender at ${blender}: ${result.error.message}`);
		process.exitCode = 1;
	} else if (result.status !== 0) {
		process.exitCode = result.status ?? 1;
	}
} finally {
	await rm(temporary, { recursive: true, force: true });
}
