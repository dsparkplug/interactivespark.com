import { relative, sep } from "node:path";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { siteWideHeaders } from "./build/headers.ts";
import { settingDescriptions } from "./build/settingDescriptions.ts";
import { forestPreloadAttribute, sitePages } from "./build/sitePages.ts";
import { siteVersion, siteVersionVariable } from "./build/siteVersion.ts";
import packageJson from "./package.json" with { type: "json" };

// The forest is a lazy chunk, so without a hint the browser finds it, and the three.js chunk behind it, only after the
// main script has run. Preloading them from the page starts those downloads alongside the main script.
function preloadForest(): Plugin {
	let base = "/";
	return {
		name: "preload-forest",
		apply: "build",
		configResolved(config) {
			base = config.base;
		},
		transformIndexHtml: {
			order: "post",
			handler(_html, { bundle }) {
				if (!bundle)
					return [];

				const chunks = Object.values(bundle).flatMap((output) => (output.type === "chunk" ? [output] : []));
				const forest = chunks.find((chunk) => /[\\/]InteractiveForest\.tsx$/.test(chunk.facadeModuleId ?? ""));
				if (!forest)
					throw new Error("The InteractiveForest chunk is missing, so its preload cannot be added.");

				const entry = new Set(chunks.filter((chunk) => chunk.isEntry).flatMap((chunk) => [chunk.fileName, ...chunk.imports]));
				const files = new Set<string>();
				const visit = (fileName: string): void => {
					if (files.has(fileName) || entry.has(fileName))
						return;

					files.add(fileName);
					for (const imported of chunks.find((chunk) => chunk.fileName === fileName)?.imports ?? [])
						visit(imported);
				};
				visit(forest.fileName);
				return [...files].map((file) => ({
					tag: "link",
					attrs: { rel: "modulepreload", crossorigin: true, href: `${base}${file}`, [forestPreloadAttribute]: true },
					injectTo: "head" as const,
				}));
			},
		},
	};
}

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// Ignores only the hidden folders at the project root, where git worktrees may be nested. A glob such as **/.*/**
// would also match every file when the dev server itself runs inside one of those worktrees. A hidden file at the root,
// such as .env, is still watched.
function isInHiddenRootFolder(file: string): boolean {
	const [first = "", ...rest] = relative(projectRoot, file).split(sep);
	return rest.length > 0 && first.startsWith(".") && first !== "..";
}

const coverageTarget = { lines: 80, statements: 80, functions: 80, branches: 80 };

export default defineConfig({
	plugins: [react(), preloadForest(), sitePages(), settingDescriptions()],
	define: {
		__SITE_VERSION__: JSON.stringify(siteVersion(packageJson.version, process.env[siteVersionVariable])),
	},
	resolve: {
		alias: [
			{ find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
			{ find: /^three$/, replacement: fileURLToPath(new URL("./src/experience/scene/threeWebGpuOnly.ts", import.meta.url)) },
		],
		dedupe: ["react", "react-dom", "three"],
	},
	optimizeDeps: {
		// Pre-bundle every three entry point in one pass; separate passes duplicate three's core and the node
		// renderer then silently never starts.
		include: ["three", "three/webgpu", "three/tsl", "three/examples/jsm/tsl/display/BloomNode.js", "@react-three/fiber"],
	},
	server: {
		// A launcher that runs several dev servers can pass a free port in PORT; without it Vite starts at 5173.
		port: process.env.PORT ? Number(process.env.PORT) : undefined,
		strictPort: process.env.PORT !== undefined,
		watch: {
			// Worktrees nested in the project folder are full checkouts, and the asset sources and archive never feed
			// the dev server.
			ignored: [
				"**/*.tmp",
				"**/coverage/**",
				"**/test-results/**",
				"**/playwright-report/**",
				isInHiddenRootFolder,
				"**/assets-source/**",
				"**/archive/**",
			],
		},
	},
	preview: {
		headers: siteWideHeaders(),
	},
	build: {
		target: "es2023",
		rolldownOptions: {
			output: {
				codeSplitting: {
					// React and the stores are claimed first so the forest's groups cannot take them in as dependencies.
					// Otherwise the main script imports React from the React Three Fiber chunk and waits on three.js. Only top-level
					// copies are claimed, so leva's own zustand stays in the tuning panel's lazy chunk.
					groups: [
						{
							name: "react",
							test: /^(?:(?!node_modules).)*node_modules[\\/](react|react-dom|scheduler|zustand|use-sync-external-store)[\\/]/,
							priority: 1,
						},
						{ name: "three", test: /node_modules[\\/]three[\\/]/ },
						{ name: "react-three", test: /node_modules[\\/]@react-three[\\/]/ },
					],
				},
			},
		},
		// three.webgpu.js and three.core.js are single modules that rolldown cannot split, about 1.21 MB minified together.
		// The chunk is lazy-loaded with the forest and cached on its own; the limit sits just above it to catch growth.
		chunkSizeWarningLimit: 1250,
	},
	test: {
		allowOnly: false,
		// The simulation tests keep a whole core busy, so a worker for every hardware thread finishes the suite no sooner and
		// slows each test enough to pass its time limit.
		maxWorkers: "50%",
		clearMocks: true,
		restoreMocks: true,
		unstubGlobals: true,
		projects: [
			{
				extends: true,
				test: {
					name: "node",
					environment: "node",
					include: ["src/**/*.test.ts", "server/**/*.test.ts", "build/**/*.test.ts"],
					setupFiles: ["./src/test/consoleGuard.ts", "./src/test/networkGuard.ts", "./src/test/realTimers.ts"],
				},
			},
			{
				extends: true,
				test: {
					name: "dom",
					environment: "jsdom",
					include: ["src/**/*.test.tsx"],
					setupFiles: ["./src/test/consoleGuard.ts", "./src/test/networkGuard.ts", "./src/test/setup.ts", "./src/test/realTimers.ts"],
				},
			},
		],
		coverage: {
			provider: "v8",
			include: ["src/**/*.{ts,tsx}", "server/**/*.ts", "build/**/*.ts"],
			exclude: ["**/*.test.{ts,tsx}", "src/test/**", "server/test/**", "src/main.tsx"],
			reporter: ["text", "html", "lcov"],
			// The targets in TESTING.md, enforced by `bun run check` and `bun run test:coverage`.
			thresholds: {
				"src/experience/simulation/**": coverageTarget,
				"src/experience/procedural/**": coverageTarget,
				"src/experience/config/**": coverageTarget,
				"src/experience/discoveries/{selection,placement}.ts": coverageTarget,
				"server/**": coverageTarget,
			},
		},
	},
});
