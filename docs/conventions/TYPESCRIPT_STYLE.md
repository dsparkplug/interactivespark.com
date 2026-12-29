# TypeScript / TSX Style Guidelines

These rules apply to all TypeScript and TSX in this repository, tests included. Most of them are enforced by ESLint (see [Automated enforcement](#automated-enforcement)); the rest rely on review.

## Formatting

- **Tabs** for indentation, displayed at width 4.
- **Double quotes** and **semicolons**.
- **LF line endings** (enforced by `.gitattributes`).
- **Keep arguments together.** A call with several arguments stays on one line unless it exceeds about 120 characters. No lint rule limits line length, so this is a guide for code only. Prose, such as the text of a content page, need not be wrapped at all.
- **Wrap long lines one item per line.** A long signature puts one parameter per line with a trailing comma, a long object literal or JSX element one option or prop per line, and a long condition breaks before an operator.
- **British English** in comments, docs and user-facing text: "colour", "initialise", "behaviour".

## Control flow

### 1. Statement bodies always go on the next line

```ts
// ✅ Correct
if (!leaf)
	continue;

if (result.error)
	return;

while (hasMore)
	process();

// ❌ Wrong
if (!leaf) continue;
if (result.error) return;
while (hasMore) process();
```

This applies to `if`, `else`, `else if`, `for`, `while`, `do`, and any other control flow statement.

### 2. Single-statement bodies don't use braces

```ts
// ✅ Correct
if (cond)
	x = 1;
else
	x = 0;

// ❌ Wrong
if (cond) {
	x = 1;
} else {
	x = 0;
}
```

### 3. Multi-statement bodies always use braces, with each statement on its own line

```ts
// ✅ Correct
if (result.error) {
	setError(result.error);
	return;
}

// ❌ Wrong (single line with braces)
if (result.error) { setError(result.error); return; }

// ❌ Wrong (no braces around multiple statements)
if (result.error)
	setError(result.error); return;  // misleading: the second statement isn't conditional
```

A body that is itself a nested control statement spanning several lines also takes braces, so the nesting is obvious.

### 4. Blank line after `return`, `continue`, `break`

Leave a blank line after an early-exit statement when more code follows in the same block. The blank line visually separates the early-exit branch from the main flow.

```ts
// ✅ Correct
function process(items: Item[]): void {
	if (items.length === 0)
		return;

	for (const item of items) {
		if (item.skip)
			continue;

		doWork(item);
	}
}
```

Exception: when the early exit is the **last statement before a closing brace**, or is followed directly by another early-exit `if` or by the block's final `return` or `throw`, no blank line is needed.

```ts
// ✅ Correct
function pick(x: number): string {
	if (x < 0)
		return "negative";
	if (x === 0)
		return "zero";
	return "positive";
}
```

### 5. `else` chains stay together

```ts
// ✅ Correct
if (a)
	handleA();
else if (b)
	handleB();
else
	handleDefault();

// ✅ Also correct (when bodies are multi-statement)
if (a) {
	handleA();
	log("A");
} else {
	handleDefault();
	log("default");
}
```

### Empty blocks

Empty bodies may stay on a single line: `try { risky(); } catch { /* ignore */ }`. For non-trivial empty handling, prefer the multi-line form.

### Why these rules

- **Diff hygiene**: when a body grows from one statement to two, only the new line is added.
- **Debugger friendliness**: a breakpoint on the body line is unambiguous when the body is on its own line.
- **Visual scanning**: control-flow keywords on aligned lines are easier to scan than condensed inline forms.

These rules don't apply to **arrow function bodies** (`() => expr` versus `() => { stmt; }` is a semantic difference) or to **JSX**, whose layout follows component structure.

### Expand dense expressions

Prefer an `if`/`else` or a small named helper over a nested or multi-line ternary. A single, short ternary is fine.

## Comments

Default to **no comment**. Code should be clean, readable and self-documenting; a comment is the exception, not the habit.

- Do not add a comment unless it explains a highly complex or non-obvious workaround: the *why* that the code itself can't convey.
- Never write boilerplate that restates what the code already says.
- Write comments as prose, not bullet lists. If you reach for bullets, the content belongs in a doc.
- Keep comments tight. If a block comment is more than about 4 lines, it is probably a design note that belongs in `docs/`.
- Avoid parenthetical example dumps. One concrete example is fine; three crammed into parentheses is noise.
- Describe current behaviour in present tense. Don't narrate how the code changed ("previously", "no longer", "now does X").
- Don't preface a function with an exhaustive contract. The reader needs the shape of the intent, not a specification.

Shader code (TSL node graphs) is the one place where a short comment naming the technique ("curl noise", "Schlick rim") often earns its place, because the maths is not self-describing.

## Naming

- `camelCase` for variables, functions and properties; `PascalCase` for types, enums, enum members, classes and components.
- **Private fields and accessors use `_camelCase`**, declared with the `private` keyword (`private readonly _velocity = new Vector2();`). Private methods, including arrow-function fields used as bound event handlers, use plain `camelCase`. Constants that are private to a module use plain `camelCase`; exported constants use `camelCase` too unless they are enum-like.
- Component files are named after the component (`SparkTrail.tsx`). Other modules use `camelCase` file names (`seededRandom.ts`), except a file whose main export is a class, which is named after the class (`PointerTracker.ts`).
- One exported component or class per file. Small private helpers may share the file.

## Types & components

### Use string enums, not string-literal unions

For a closed set of named values, declare a string-valued `enum` rather than a `"a" | "b"` union:

```ts
export enum DiscoveryType {
	Kangaroo = "kangaroo",
	MountainBike = "mountain-bike",
}
```

String enums are nominal, so a typo or a stray string cannot pass as a member, and `Record<Enum, T>` gives exhaustiveness checks. Values stay readable in JSON configuration and debug output. Validate with `z.enum(DiscoveryType)`, default with `DiscoveryType.Kangaroo`, compare with `=== DiscoveryType.Kangaroo`.

`erasableSyntaxOnly` is deliberately off in `tsconfig` because it forbids enums.

### Centralise per-value labels in helpers, not inline ternaries

Map an enum to display strings with a `Record<Enum, string>` plus a small accessor (`discoveryLabel(type)`), not a repeated `x === A ? … : …` ternary. A full `Record<Enum, string>` (no `Partial`) means adding an enum member won't compile until it has a label. Use `Partial<Record<…>>` only when a value is intentionally unmapped, and give the accessor a fallback.

### Where types live

- App-wide shared types and enums go in `src/types/`.
- Types for the interactive experience go in `src/experience/types/`, so the experience stays self-contained.
- Types derived from the configuration schema are exported from `src/experience/config/schema.ts` via `z.infer`.

Components and pages import types rather than declaring shared ones inline. A props type used only by one component may stay in that component's file.

A module that the server or the end-to-end tests also import uses relative imports, not `@/`, because only the app's TypeScript project defines `paths`. Examples are `src/storage/storageKeys.ts`, `src/analytics/eventSchema.ts` and the types under `src/experience/types/`.

| Project | Checks | Environment |
|---|---|---|
| `tsconfig.app.json` | `src/` | The DOM, with the `@/` path alias |
| `tsconfig.node.json` | The Vite and Playwright configurations, `e2e/` and `build/` | Node, no `paths` |
| `tsconfig.worker.json` | The server and the Pages Function | The WebWorker library rather than the DOM, without Node's types, as they run on Cloudflare's Workers runtime |
| `tsconfig.worker-tests.json` | The server tests | The WebWorker library with Node's types, for Node's SQLite |
| `tsconfig.scripts.json` | `scripts/`, with `e2e/global.d.ts` for the test hook that the scripts read in the browser | Node |
| `tsconfig.node-scripts.json` | The scripts run by `node` and the modules they import, such as `build/assetFolders.ts` | Node's own resolution, which needs the extension on every import, and only the syntax Node can strip, so no enums. A script that reads the page's test hook cannot be checked here, because the forest's types use enums and leave out the extensions, so only the modules it imports are listed. `build/scriptProjects.test.ts` checks that the list is complete, and that every import of a script names a file that exists |

### Prefer a function type over `React.FC`

For a field or prop that holds a component, type it `(props: Props) => ReactNode`, not `React.FC<Props>`. Declare components as plain functions that destructure their props in the signature: `export function Spark({ size, colour }: SparkProps): ReactNode`. Give an optional prop its default there too, rather than reading `props.size` or destructuring inside the body.

### Explicit types where they help the reader

- Exported functions declare their return type.
- Local variables rely on inference when the type is obvious from the right-hand side; annotate when it is not.
- Never use the non-null assertion `!`. Narrow with a check, or restructure so the value cannot be absent.
- Avoid `any`. Use `unknown` and narrow.

## General principles

1. **Consistency**: follow existing patterns in the file or folder you're modifying.
2. **Readability**: code is read more often than written; optimise for comprehension.
3. **Simplicity**: prefer straightforward solutions over clever ones.
4. **YAGNI**: don't add functionality until it's needed.
5. **DRY, measured**: reuse the building blocks in `src/experience/shared/` rather than copying them, but don't abstract prematurely. Three similar lines are often better than a speculative abstraction.

## Automated enforcement

`eslint.config.js` enforces these through `@stylistic` and core rules:

| Rule | Covers |
|---|---|
| `curly: ["error", "multi-or-nest", "consistent"]` | Control-flow rules 2 and 3 |
| `nonblock-statement-body-position: ["error", "below"]` | Control-flow rule 1 |
| `@stylistic/padding-line-between-statements` | Blank line after a `return`, `continue` or `break` that is a statement of its own block, such as in a `switch` case |
| `@stylistic/indent: ["error", "tab"]`, `quotes: double`, `semi: always`, `comma-spacing` | Formatting |
| `@stylistic/list-style` for braces only | A space inside `{ }` on one line. A braced list either keeps its items on the opening brace's line or puts each item on its own line. |
| `simple-import-sort/imports`, `simple-import-sort/exports` | Import order, in one block with no blank lines: side-effect imports, `node:` built-ins, packages, `@/` aliases, relative imports (parents first), CSS modules, then global CSS. Names inside the braces are sorted too, with `type` names among the others. `eslint --fix` applies it. |
| `@typescript-eslint/no-non-null-assertion`, `no-explicit-any` | Types |
| `@typescript-eslint/explicit-module-boundary-types` | Exported return types |
| `@typescript-eslint/naming-convention` | `_camelCase` for private fields, accessors and constructor parameter properties |
| `no-nested-ternary` | Expand dense expressions |
| `@typescript-eslint/no-restricted-types` | No `React.FC` or `FunctionComponent` |
| `no-restricted-imports` | `useSafeFrame` rather than `useFrame`, and the [layering rule](RENDERING.md#layering): no React, React Three Fiber or three in `simulation/`, `procedural/` or the pure files in `shared/`, outside their tests. `build/coreImports.test.ts` covers the modules those import from other folders |

String enums, label maps, where types live and the comment rules rely on review. So does control-flow rule 4 in its usual form: in `if (x)` followed by `return;` on the next line, the `return` is the body of the `if` rather than a statement of the block, so the padding rule never sees it. The scripts under `scripts/` follow every rule here except that they may use `console.log`. `eslint.config.js`, `public/theme.js` and the Apps Script are linted with the same `formattingRules` object as the TypeScript but not type-checked.

There is no Prettier: it would collapse `if (x)` bodies back onto one line. `bun run lint` runs with `--max-warnings 0`.
