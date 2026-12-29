import js from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import globals from "globals";
import tseslint from "typescript-eslint";

// The layout rules from TYPESCRIPT_STYLE.md, shared by the TypeScript and the plain JavaScript.
const formattingRules = {
	"curly": ["error", "multi-or-nest", "consistent"],
	"nonblock-statement-body-position": ["error", "below"],
	"@stylistic/indent": ["error", "tab", { SwitchCase: 1 }],
	"@stylistic/jsx-indent-props": ["error", "tab"],
	"@stylistic/quotes": ["error", "double", { avoidEscape: true }],
	"@stylistic/jsx-quotes": ["error", "prefer-double"],
	"@stylistic/semi": ["error", "always"],
	"@stylistic/comma-dangle": ["error", "always-multiline"],
	"@stylistic/brace-style": ["error", "1tbs", { allowSingleLine: true }],
	"@stylistic/eol-last": ["error", "always"],
	"@stylistic/no-trailing-spaces": "error",
	"@stylistic/no-multiple-empty-lines": ["error", { max: 1, maxEOF: 0 }],
	"@stylistic/list-style": ["error", { overrides: { "()": "off", "[]": "off", "<>": "off" } }],
	"@stylistic/comma-spacing": "error",
	"@stylistic/padding-line-between-statements": [
		"error",
		{ blankLine: "always", prev: ["return", "continue", "break"], next: "*" },
		{ blankLine: "any", prev: ["return", "continue", "break"], next: ["if", "case", "default"] },
	],
};

const useFrameRestriction = {
	name: "@react-three/fiber",
	importNames: ["useFrame"],
	message: "Use useSafeFrame, so an error in the frame loop reaches the error boundary.",
};

const layeringMessage = "This module is pure TypeScript. See the layering rule in docs/conventions/RENDERING.md.";

export default defineConfig([
	globalIgnores(["dist", "coverage", "playwright-report", "test-results", "node_modules", ".*/"]),
	{
		files: ["**/*.{ts,tsx}"],
		extends: [
			js.configs.recommended,
			tseslint.configs.recommendedTypeChecked,
			reactHooks.configs.flat["recommended-latest"],
			reactRefresh.configs.vite,
		],
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
		plugins: {
			"@stylistic": stylistic,
		},
		rules: {
			...formattingRules,
			"eqeqeq": ["error", "always"],
			"no-console": ["error", { allow: ["warn", "error"] }],
			"@typescript-eslint/no-non-null-assertion": "error",
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/explicit-module-boundary-types": "error",
			"@typescript-eslint/consistent-type-imports": "error",
			"@typescript-eslint/no-empty-object-type": ["error", { allowInterfaces: "with-single-extends" }],
			"@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
			"no-nested-ternary": "error",
			"no-restricted-imports": ["error", { paths: [useFrameRestriction] }],
			"@typescript-eslint/naming-convention": [
				"error",
				{ selector: ["classProperty", "accessor", "parameterProperty"], modifiers: ["private"], format: ["camelCase"], leadingUnderscore: "require" },
			],
			"@typescript-eslint/no-restricted-types": ["error", {
				types: {
					"React.FC": "Type the component as a function returning ReactNode.",
					"FC": "Type the component as a function returning ReactNode.",
					"React.FunctionComponent": "Type the component as a function returning ReactNode.",
					"FunctionComponent": "Type the component as a function returning ReactNode.",
				},
			}],
		},
	},
	{
		files: ["**/*.{ts,tsx,js}"],
		plugins: {
			"simple-import-sort": simpleImportSort,
		},
		rules: {
			// One group, so there are no blank lines between kinds. Side-effect imports such as threeElements come first
			// because they must run before anything else, except global CSS, which stays last so it wins the cascade.
			"simple-import-sort/imports": ["error", {
				groups: [[
					"^\\u0000(?!.*\\.css$)",
					"^node:",
					"^@?\\w",
					"^@/",
					"^\\.",
					"\\.module\\.css$",
					"^\\u0000.*\\.css$",
				]],
			}],
			"simple-import-sort/exports": "error",
		},
	},
	{
		// The simulation core, and every file in shared/ except those built on three. build/coreImports.test.ts follows
		// the core's imports into the modules outside these folders.
		files: ["src/experience/{simulation,procedural,shared}/**/*.ts"],
		ignores: ["**/*.test.ts", "src/experience/shared/{InstancedChunkLayer,colour}.ts"],
		rules: {
			// A block's rule replaces the general one, so the useFrame restriction is repeated here.
			"no-restricted-imports": ["error", {
				paths: [
					useFrameRestriction,
					{ name: "react", message: layeringMessage },
					{ name: "react-dom", message: layeringMessage },
					{ name: "three", message: layeringMessage },
				],
				patterns: [
					{ group: ["react/*", "react-dom/*", "three/*", "@react-three/*"], message: layeringMessage },
				],
			}],
		},
	},
	{
		files: ["src/experience/scene/useSafeFrame.ts"],
		rules: {
			"no-restricted-imports": "off",
		},
	},
	{
		files: ["**/*.test.{ts,tsx}", "e2e/**/*.ts", "src/test/**/*.ts"],
		rules: {
			"@typescript-eslint/explicit-module-boundary-types": "off",
		},
	},
	{
		// These print their results to the terminal.
		files: ["scripts/**/*.ts"],
		rules: {
			"no-console": "off",
		},
	},
	{
		files: ["eslint.config.js"],
		extends: [js.configs.recommended],
		languageOptions: {
			globals: globals.node,
		},
		plugins: {
			"@stylistic": stylistic,
		},
		rules: {
			...formattingRules,
			"eqeqeq": ["error", "always"],
		},
	},
	{
		// Both run as they stand, one before the page paints and one in Google's environment, so neither is a module.
		files: ["public/theme.js", "scripts/apps-script/*.gs"],
		extends: [js.configs.recommended],
		languageOptions: {
			sourceType: "script",
		},
		plugins: {
			"@stylistic": stylistic,
		},
		rules: {
			...formattingRules,
			"eqeqeq": ["error", "always"],
		},
	},
	{
		files: ["public/theme.js"],
		languageOptions: {
			globals: globals.browser,
		},
	},
	{
		files: ["scripts/apps-script/*.gs"],
		languageOptions: {
			globals: {
				ContentService: "readonly",
				MailApp: "readonly",
				PropertiesService: "readonly",
				Session: "readonly",
			},
		},
		rules: {
			// Google calls doPost, so nothing in the file does.
			"no-unused-vars": ["error", { varsIgnorePattern: "^doPost$", caughtErrors: "none" }],
		},
	},
]);
