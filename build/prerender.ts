import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build, type Plugin, type ResolvedConfig, type Rolldown } from "vite";

// The exports of src/app/prerender.tsx, once built for Node.
export interface Prerenderer {
	renderRoute: (path: string) => Promise<string>;
	structuredDataFor: (path: string) => string;
}

const prerenderEntry = "src/app/prerender.tsx";
const forestModule = /[\\/]src[\\/]experience[\\/]InteractiveForest\.tsx$/;

// The forest needs a browser and a GPU, so the prerender build replaces it with a component that renders nothing, and
// three.js stays out of the bundle.
function withoutForest(): Plugin {
	return {
		name: "prerender-without-forest",
		enforce: "pre",
		load(id) {
			return forestModule.test(id) ? "export default function InteractiveForest() { return null; }" : undefined;
		},
	};
}

function isPrerenderer(module: unknown): module is Prerenderer {
	return typeof module === "object"
		&& module !== null
		&& "renderRoute" in module
		&& typeof module.renderRoute === "function"
		&& "structuredDataFor" in module
		&& typeof module.structuredDataFor === "function";
}

function entryChunk(output: Awaited<ReturnType<typeof build>>): Rolldown.OutputChunk {
	const results = Array.isArray(output) ? output : [output];
	for (const result of results) {
		if (!("output" in result))
			continue;

		const chunk = result.output.find((file) => file.type === "chunk" && file.isEntry);
		if (chunk?.type === "chunk")
			return chunk;
	}
	throw new Error(`The prerender build of ${prerenderEntry} produced no entry chunk.`);
}

// Builds the routes for Node as one self-contained file, so it imports nothing from the folder it is written to, and
// loads it from a folder of its own, so builds running side by side cannot overwrite each other's copy.
export async function buildPrerenderer(config: ResolvedConfig): Promise<Prerenderer> {
	const output = await build({
		configFile: config.configFile,
		mode: config.mode,
		logLevel: "warn",
		plugins: [withoutForest()],
		ssr: { noExternal: true },
		build: {
			ssr: prerenderEntry,
			write: false,
			copyPublicDir: false,
			rolldownOptions: { output: { codeSplitting: false } },
		},
	});
	const folder = await mkdtemp(join(tmpdir(), "interactivespark-prerender-"));
	try {
		const file = join(folder, "prerender.mjs");
		await writeFile(file, entryChunk(output).code);
		const module: unknown = await import(pathToFileURL(file).href);
		if (!isPrerenderer(module))
			throw new Error(`${prerenderEntry} does not export renderRoute and structuredDataFor.`);
		return module;
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}
