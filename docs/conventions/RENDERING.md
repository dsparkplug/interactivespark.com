# Real-time Rendering Conventions

These rules govern everything under `src/experience/`. They exist because the experience runs a frame loop at 60 fps or more, and the usual React habits are wrong there.

## Layering

- **`simulation/` and `procedural/` are pure TypeScript.** They never import React, React Three Fiber or three, and nor does any module they load, wherever it lives. ESLint enforces it within the two folders and in every file in `shared/` except the three-based `InstancedChunkLayer` and `colour`, so a new file in `shared/` is pure unless it is added to that list. `build/coreImports.test.ts` follows the imports further, into `discoveries/`, `types/` and `config/`, and names the chain that leads to React or three. An `import type` from three is allowed there, since it is erased. `shared/` depends on `types/`, never on `simulation/`. Their tests may import three, for example to check a result against three's own maths. They take plain numbers and small value objects, and they are fully unit-testable under Node.
- **One `SimulationDriver` ticks the simulation** once per frame from `useSafeFrame`. Rendering components read simulation output in their own frame callbacks and write it to Three.js objects or TSL uniforms.
- **The simulation is owned by the mounted experience.** `InteractiveForest` creates it on mount, and it is released with the experience on unmount. Never hold experience state in a module-level singleton, because the forest must unmount cleanly when the user navigates away.

## The frame loop

- **No React state updates inside `useFrame`.** High-frequency values live in the simulation, refs, typed arrays, Three.js objects or uniforms.
- **The UI store (`experienceUiStore`) is written only on transitions**, such as a discovery appearing or the quality level changing. Never write to it every frame.
- **No allocation in the frame loop.** Reuse scratch vectors, colours and matrices declared at module or instance level. Don't create closures, arrays or objects per frame.
- **Register frame callbacks with `useSafeFrame`**, never `useFrame` directly (ESLint enforces it). React Three Fiber's loop has no `try` around its callbacks, so a throw would freeze the canvas; `useSafeFrame` hands it to React instead, and the route's error page shows and reports it. The fallback scene is only for a browser that cannot render: one with neither WebGPU nor WebGL2, or whose renderer fails to start, which `createRenderer` marks with a `RendererStartError` for `ExperienceErrorBoundary` to catch. A GPU device or WebGL context lost after start-up is the same case. `createRenderer` sets `onDeviceLost` on the renderer, which both backends call, so the loss is recorded as a `RendererLostError` and the fallback scene replaces the frozen canvas.
- **Everything that moves follows `accessibility.motionScale`.** Drive a cycle from `VisualFrame.motionTime`, and scale the size of a flicker by `motion`. A clock that something else waits on, such as a bus shelter scene's, takes its pace from `scenePace`, which never reaches 0.
- **Clamp `delta`.** A backgrounded tab can deliver a delta of several seconds; the driver caps it so springs and particles don't explode.

## Resources

- **Dispose everything you create**: geometries, materials, textures, render targets and compute buffers. Objects that R3F creates declaratively in JSX are disposed by R3F; objects created imperatively in `useMemo` or a class are disposed in the matching cleanup.
- **Cap every growing collection.** Particle counts, trail points and burst emitters have fixed maximums from configuration. Nothing accumulates indefinitely.
- **Keep `dispose` reusable.** An object made in `useMemo` or `useState` and disposed in an effect cleanup can be used again afterwards, because React's StrictMode runs the cleanup and then the effect a second time on the same object in development. three recreates disposed GPU resources when they are next used, and a class that holds its own state resets it in `dispose`, as `DiscoveryStage` does. Work with side effects, such as starting downloads, belongs in an effect rather than in the initialiser, since React may call an initialiser twice and discard one result.
- **Prefer instancing.** Repeated objects (trees, rocks, grass, canopy cards) use `InstancedChunkLayer`, never one mesh per object.
- **Never rebuild on a quality step.** A buffer whose size a quality preset changes is sized with `useHighWaterMark` and draws only the current count (instances, stars, trail points). The particle buffers are GPU storage buffers. three frees a storage buffer when a geometry that uses it is disposed, as `InstancedChunkLayer` relies on, but the particles are read by compute and by three's shared sprite quad, which is never disposed, so a rebuilt system would leave its buffers behind. They are allocated once at the setting's limit instead, and a restart carries the system over rather than building another. Work that takes more than about a millisecond, such as building a chunk or re-centring the ground, is spread over several frames rather than done in one.
- **Compile behind the loading screen.** Anything that first appears later, such as a discovery model, eyeshine or the bat, is drawn once while the loading screen is up and reports its pending work through `LoadingWork`. The bloom and plain render paths draw to different targets and so need separate pipelines; both are drawn while loading, and `PostProcessing` stays mounted when bloom is off. While loading, `compileInParallel` has three compile the shaders side by side rather than one after another, and the loading screen waits for them. It wraps the renderer backend's `createRenderPipeline`, so check it when upgrading three. A shader that is slow on its own still holds the screen up, so keep noise calls few, above all in functions a shader uses more than once.
- **Load large assets behind the loading screen.** `InteractiveForest` asks `AssetLibrary` to preload the discovery models and textures, and the loading screen waits for them.
- **Make textures in slices.** A texture that takes more than a few milliseconds to make in code is drawn in short slices that do not wait for frames, and reports its pending work through `LoadingWork`, as `createScribbleTexture` does for the scribbles.
- **Discoveries have no placeholder models.** A discovery type is marked unavailable to the `DiscoveryDirector` until every model it needs has loaded and `DiscoveryStage` has drawn each of its variants once, so one still downloading or compiling when the loading screen times out appears once it is ready, and one whose download failed on every retry (`downloads.retries`) never appears.

## Configuration

- **No tuning numbers in components.** Every radius, speed, intensity, colour, count and gameplay or visibility threshold comes from the resolved configuration. Structural and art constants may stay as named constants beside the code that uses them. See [CONFIGURATION.md](CONFIGURATION.md).
- **Read live settings by reference each frame** (`config.current.light.expandRate`). Don't copy them into locals that outlive a frame.
- **Rebuild only on `Rebuild` keys.** A component that builds geometry subscribes to the keys it depends on and rebuilds only when they change. A setting read only when the runtime is created, such as the trail shape, is marked `Restart` instead, so the tuning panel restarts the forest to apply it.

## Reuse

Implement a concept once and parameterise it, rather than copying it per feature. Most of these building blocks live in `src/experience/shared/`:

| Building block | Used by |
|---|---|
| `Spring`, `damp` | Spark follow, the torch's glow and beam, travel speed, camera |
| `RingBuffer` | Trail points |
| `InstancedChunkLayer` | Trees and their dead stubs, canopy, rocks, stumps, grass, ghost fungi and their pools of light, mushrooms, native plants, the trail's roots, timber and markers |
| `KeepClearGrid` (`procedural/`) | Keeping native plants out of every discovery's room, the views of clearings that could hold a tent, and ghost fungus |
| `createRockShape` and `rockSurface` (`procedural/rockForms`), and `stumpCut` (`procedural/stumpForm`) | Both drawing rocks and stumps and growing coral peas over them, so the two always match |
| `seedChance` (`materials/instanceSeed`) | Every choice a shader makes from a tree's seed, such as rough bark, scribbly gums and their scribbles |
| `setColour` | Every configuration colour copied onto a uniform or `Color` each frame, which it does without parsing the string again |
| `treeSway` (`shared/`) and its node `windSway` (`materials/`), and `plantSway` beside it | Trunks and the leaf cards hung from them, so a card's hang point moves with its branch. `plantSway` moves the native plants' stems and pieces in the same way. Their strength and speed are held once, on `SparkField` |
| `alphaCutoff` (`shared/`) | The cut-off of the foliage and plant cards, and the plant atlas build, which keeps each plant's cover at it |
| `gust` and `flutter` (`materials/windSway`) | The flutter of grass, gum-leaf cards and the native plants' pieces in the grass wind |
| Spark-field uniforms (`materials/SparkField`) | Every procedural material that reacts to the spark |
| `pulseRing` (`materials/sparkLight`) and `softDisc` (`materials/softDisc`) | The pulse on the ground and the dust it pushes; the glow sprites, stars, dust and the tent's fire pool |

## Determinism

- Use the seeded random streams from `procedural/seededRandom.ts`, never `Math.random()`, for anything that affects layout or discoveries. Fork a stream per subsystem (`rng.fork("trees")`) so changing one generator does not reshuffle another.
- Purely cosmetic jitter inside shaders may use noise functions of time and position.
- **New choices a shader makes from an instance's seed are made at each vertex**, and passed on with `varying`. A seed blended across a triangle differs slightly from pixel to pixel, and its hash then differs completely, which looks grainy. A yes or no choice is put through `step(0.5, …)` afterwards. A whole number, such as `ScribblePattern`'s tree key, is rounded.

## Renderer

- The renderer is `WebGPURenderer` from `three/webgpu`, with TSL node materials from `three/tsl`. It falls back to its WebGL2 backend automatically, and `?renderer=webgl` forces that backend.
- Don't use `ShaderMaterial`, `onBeforeCompile` or helpers from other libraries built on GLSL shader materials, such as many of drei's; they don't work with the node renderer.
- The active backend is exposed as `data-renderer` on the experience root (`webgpu`, `webgl` or `fallback`).

## Accessibility and motion

- Respect `prefers-reduced-motion` through the reduced-motion configuration layer, not ad hoc checks in components.
- The experience must stay usable with the keyboard (arrow keys guide the spark) and announce discoveries through the live region.
