# Interactive Spark

[![Check](https://github.com/dsparkplug/interactivespark.com/actions/workflows/check.yml/badge.svg)](https://github.com/dsparkplug/interactivespark.com/actions/workflows/check.yml)

Interactive Spark is an interactive artwork in the browser. You guide a small warm spark through a dark Australian eucalypt forest at night. Moving travels along a winding trail, and pausing lets the light widen and reveal wildlife and other discoveries in the bush. The forest is one lazily loaded feature inside an ordinary React site, which also has text pages, a contact form and a music player whose tunes are found in the forest.

![The spark on a forest trail at night, lighting up a kangaroo beside the path](public/og-image.jpg)

The kangaroo in this image is a CC BY 4.0 model by Stephengury; the [asset licences](#licence) give the details.

**Live site:** [interactivespark.com](https://interactivespark.com)

## Architecture in brief

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) describes the whole design. In short:

- **A headless core.** The simulation (pointer, movement, camera, spark, torch and discoveries) and the procedural generation (terrain, trail and forest layout) are plain TypeScript. Lint and a test keep React and three.js out of them, so the whole interaction can run frame by frame in a unit test.
- **One tick per frame.** `SimulationDriver` advances the simulation once per rendered frame. Rendering components then read the simulation and write to three.js objects and shader uniforms, without setting React state.
- **One configuration schema.** Every tuning value is declared once in a zod schema. Defaults, quality presets, a reduced-motion layer and developer overrides are merged over each other in that order, and the same schema drives validation, the tuning panel and the settings documentation.
- **WebGPU first.** The forest renders with three.js's `WebGPURenderer` and TSL node materials, falls back to WebGL2 automatically, and shows a static scene when neither works.
- **Privacy-preserving usage statistics.** A Cloudflare Pages Function validates batched events and stores them in a D1 database, counting visitors with a hash salted per day.

## Engineering highlights

- **A deterministic simulation.** Every random choice draws from a seeded stream forked per subsystem, so one seed gives the same forest. Tests drive the real loop at 60 frames per second under Node ([src/test/guideSpark.ts](src/test/guideSpark.ts)).
- **Frame-rate independent motion.** [Spring.ts](src/experience/shared/Spring.ts) takes a closed-form critically damped step, and [TravelController.ts](src/experience/simulation/TravelController.ts) integrates the same spring to predict where travel will stop.
- **A streamed, order-independent world.** [TrailProfile.ts](src/experience/procedural/TrailProfile.ts) derives every trail feature from hashed cells with no stored state, and [forestChunk.ts](src/experience/procedural/forestChunk.ts) builds the forest in chunks spread over several frames, with a result that does not depend on the order chunks are built in.
- **Instancing without stutter.** [InstancedChunkLayer.ts](src/experience/shared/InstancedChunkLayer.ts) packs every visible chunk into one instanced mesh, with stable per-item seeds and partial GPU uploads.
- **No hitch on a first discovery.** [DiscoveryStage.ts](src/experience/discoveries/DiscoveryStage.ts) builds each model once and draws it for one frame behind the camera during loading, so its shaders compile before the visitor meets it.
- **One schema for every setting.** [schema.ts](src/experience/config/schema.ts) supplies validation, ranges, the tuning panel ([buildTuningSchema.ts](src/experience/dev/buildTuningSchema.ts)) and its tooltips, and a test fails when the [Settings Guide](docs/guides/SETTINGS.md) falls out of step.
- **Analytics tested on real migrations.** One event schema is shared by the browser and the server. [server/test/sqliteD1.ts](server/test/sqliteD1.ts) runs the real D1 migrations on Node's SQLite, and [queryPlans.test.ts](server/analytics/queryPlans.test.ts) checks that the reports use indexes.
- **Strict by default.** TypeScript is strict, ESLint runs with zero warnings allowed, every dependency is pinned to an exact version, and the end-to-end tests fail on any page error, refused setting or missing asset.

## Project layout

| Path | What it holds |
|---|---|
| `src/` | The site: the app shell and pages, the contact form, the music player, the analytics client, and the forest under `src/experience/` |
| `e2e/` | Playwright end-to-end tests against the production build |
| `functions/` | The two Cloudflare Pages Functions, thin entry points at `/api/events` and `/api/contact` |
| `server/` | The server code for the usage statistics and the contact form that the Functions call, with its tests and a D1 stand-in on Node's SQLite |
| `migrations/` | The D1 database schema, applied with Wrangler |
| `build/` | Vite plugins that write each page's HTML and the settings tooltips, and tests that check the repository's own files |
| `scripts/` | The asset pipeline, model rigging, link preview image, flash check, usage statistics, contact message and deploy scripts |
| `public/` | Files served as they are: icons, the link preview images, `robots.txt` and the Cloudflare `_headers` and `_routes.json` |
| `tsconfig.*.json` | One TypeScript project each for the app, the Node-side tooling and tests, the Workers server, the server tests and the scripts, referenced from `tsconfig.json` |

## Running it

The project builds and tests on Windows, macOS and Linux. You need:

- [Bun](https://bun.sh) 1.4 or later, as the package manager and script runner.
- [Node.js](https://nodejs.org) 22.22.2 or later on 22, 24.15 or later on 24, or 26 and later, on `PATH`. Vitest, Playwright and the server tests (which use `node:sqlite`) run under Node.
- A browser with WebGPU for the full experience. Other browsers use the WebGL2 renderer.

```bash
bun install --frozen-lockfile
bun run dev          # the dev server
bun run check        # lint, typecheck, unit tests with coverage and the production build
```

The [Check workflow](.github/workflows/check.yml) runs `bun run check`, which includes the coverage thresholds, on every push and pull request, and the end-to-end suite, split across three machines, on pushes to `main`. The badge at the top of this page shows its result.

For the end-to-end tests, install the browsers once and then run the suite. On Linux, add `--with-deps` to the install so the system libraries come too.

```bash
bunx playwright install chromium webkit
bun run e2e
```

Add `?debug` to the address for the tuning panel and frame statistics, `?seed=<n>` for a fixed forest, `?quality=low|medium|high` to force a quality level, and `?renderer=webgl` to force the WebGL2 renderer. [DEVELOPMENT.md](docs/guides/DEVELOPMENT.md) lists every parameter and script. Rebuilding the assets and rigging models need extra tools and the original source files, which are not in the public repository because of their size. [ASSETS.md](docs/guides/ASSETS.md) describes both.

## Deploying a copy

The site runs on Cloudflare Pages, with a D1 database for the usage statistics and the contact messages. `bun run deploy` runs every check, then builds the site into a temporary folder and uploads it with Wrangler. Before deploying a copy, change these to your own:

| File | What to change |
|---|---|
| `wrangler.toml` | The project `name`, and the `database_name` and `database_id` of your D1 database |
| `scripts/deploy.mjs` | The `--project-name`, and `releaseBranch` in `build/deployChecks.ts` if your production branch is not `main` |
| `src/content/pageMeta.ts` | `siteUrl`. The server accepts events only for this host, so a copy's events are refused until it changes. |
| `index.html` | The canonical address, the Open Graph tags and the author's links |
| `public/robots.txt` | The sitemap address |
| `src/music/` | The playlist, the Bandcamp copies and the tunes, which are not covered by the code licence |

The contact form needs keys of its own. Set `turnstileSiteKey` in `src/content/contact.ts` to your Turnstile widget's site key, and follow the [one-off setup](docs/guides/CONTACT.md#one-off-setup) in CONTACT.md for the secrets.

Then follow the one-time setup in [ANALYTICS.md](docs/guides/ANALYTICS.md#one-time-setup). Its rate limiting rule is part of the deployment, not an optional extra. It lives in the Cloudflare dashboard rather than in the code, and without it the endpoint has no limit per client. ANALYTICS.md also describes the [trade-offs](docs/guides/ANALYTICS.md#accepted-trade-offs) that remain with the rule in place.

## Documentation

| Document | What it covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the site and the forest fit together, and what happens in one frame |
| [docs/guides/](docs/guides/) | Development, the light and discoveries, every setting, the usage statistics, the contact form and the assets |
| [docs/conventions/](docs/conventions/) | The rules for TypeScript, rendering, configuration, testing and the user interface |

## Licence

The code is released under the [MIT licence](LICENSE).

The MIT licence does not cover the media. The textures and some models are shared by others under CC0 or CC BY 4.0, and the generated models, the snake image and the tunes are the author's own, with all rights reserved. [LICENSE-ASSETS.md](LICENSE-ASSETS.md) lists every asset with its licence and attribution.
