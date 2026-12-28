# Architecture

Interactive Spark is an ordinary React site with one interactive feature: the forest. The site shell, its pages and the music player know nothing about Three.js, and the forest is a single lazily loaded component, `InteractiveForest`, that the home page mounts. Leaving the page unmounts it and releases everything it created.

## The site

| Folder | What it holds |
|---|---|
| `src/app/` | The router and the shell around every page |
| `src/pages/`, `src/components/` | Content pages and shared interface components |
| `src/content/` | What the pages say: discovery notes, stories, credits and each page's metadata |
| `src/music/` | The music player and the tunes that discoveries unlock |
| `src/contact/` | The contact form's schema, which the server shares, and its person check |
| `src/comfort/`, `src/theme/`, `src/storage/` | The visitor's comfort and colour theme choices, and how the site saves what it remembers |
| `src/analytics/` | Usage events, batched and sent to the site's own endpoint |
| `src/experience/` | The forest |
| `functions/`, `server/`, `migrations/` | The Cloudflare Pages Functions that receive usage events and contact messages, and their D1 database |

## The forest

The forest is split so that its behaviour can be tested without a browser or a GPU.

| Folder | Role |
|---|---|
| `simulation/` | The interaction loop: the pointer, movement, camera, spark, torch, trail and discoveries. Pure TypeScript. |
| `procedural/` | The terrain, the trail and the forest's layout, from seeded random streams. Pure TypeScript. |
| `types/` | Plain types and string enums shared by every layer |
| `config/` | The configuration schema, its defaults and presets, and the store that merges them |
| `input/` | Mouse, touch and keyboard sources that feed the simulation's pointer |
| `scene/` | The renderer, the runtime that owns one mounted forest, and the component that ticks the simulation |
| `environment/`, `spark/`, `discoveries/`, `particles/` | Components that draw what the simulation describes |
| `materials/` | TSL node materials and the torch's shading |
| `shared/` | Small building blocks used across layers, such as springs and ring buffers |
| `assets/` | Loading textures and models behind the loading screen |
| `state/` | zustand stores for the overlay, written only when something changes |
| `dev/` | The tuning panel, statistics and other tools shown with `?debug` |

`simulation/` and `procedural/` never import React, React Three Fiber or three, and nor does anything they import. ESLint and a test enforce it, outside their own tests. They take plain numbers and small value objects, so the whole interaction can run frame by frame in a unit test.

### One frame

`SimulationDriver` is the only place the simulation advances. Once per rendered frame it reads the input sources and calls `Simulation.tick`, which runs four phases in order:

1. **Steer.** The pointer is read against the trail and against any discovery the visitor is attending to, and the movement state machine decides whether the traveller moves or pauses.
2. **Advance.** The traveller moves along the trail, and the camera and the spark follow.
3. **Shine.** The click pulse, the torch and the spark's trail update from where the spark now is.
4. **Populate.** The forest streams in ahead, the discovery director places, reveals and removes discoveries, and ambient life updates.

The inputs to each part are allocated once and refilled every tick, so the loop allocates nothing. After the tick, rendering components read the simulation in their own frame callbacks and write the values to three objects and shader uniforms. They never set React state per frame; the overlay's stores change only on events such as a discovery being found.

### The torch

The spark's light is one shape, a glow around the spark and a beam towards the pointer, described by `simulation/LightShape.ts`. The simulation uses it to decide what is lit, and `materials/sparkLight.ts` is a TSL copy of the same functions that shades every surface. [DISCOVERIES.md](guides/DISCOVERIES.md) explains how the torch and the discoveries work together.

### Configuration

Every tuning value lives in a zod schema with defaults in `experience.json`. Quality presets, the reduced-motion layer and developer overrides are merged over the defaults in that order. Each setting says whether a change applies live, rebuilds geometry or restarts the forest. See [CONFIGURATION.md](conventions/CONFIGURATION.md) and the [Settings Guide](guides/SETTINGS.md).

### Determinism

Everything that affects layout or discoveries draws from seeded random streams, forked per subsystem, so one seed always gives the same forest. `?seed` fixes it, which the end-to-end tests rely on.

### Rendering

The renderer is three's `WebGPURenderer` with node materials, which falls back to WebGL2 where WebGPU is missing. A browser that can do neither shows a static fallback scene instead. A frame callback that throws shows the route's error page. A quality governor steps the quality preset down when frames are slow, and back up when there is headroom. See [RENDERING.md](conventions/RENDERING.md).

## Usage statistics

The client batches events and posts them to `/api/events`, a Cloudflare Pages Function that validates them and stores them in D1. Once a day it folds older rows into daily totals, so the database stays small. Visitors are counted with a hash that is salted per day and cannot be linked across days. See [ANALYTICS.md](guides/ANALYTICS.md).

## Tests

Vitest covers the simulation, procedural generation, configuration, components and the analytics server. Playwright drives the built site in a desktop, mobile and iPhone browser through a deterministic test mode. See [TESTING.md](conventions/TESTING.md).
