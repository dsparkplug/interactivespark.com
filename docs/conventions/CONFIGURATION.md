# Configuration Conventions

For what each setting does, see the [Settings Guide](../guides/SETTINGS.md).

Every value that shapes how the experience plays or what the visitor can see lives in configuration: radii, speeds, intensities, colours, counts, and the thresholds that decide when something happens, whether it can be seen, or how strongly. Examples are when a discovery counts as found, when eyes glint and how bright they are. The tuning panel can reach all of these.

## What may stay in code

Structural and art constants stay beside the code that uses them. These describe a fixed shape or layout rather than a feel to tune: a built model's proportions, where a rider stands beside a bike, the offsets that salt a seed, or the coefficients that give a shader its character. Give such a value a named module constant when its meaning is not obvious where it is used. Literals that only build a model's geometry, inside the constructor that builds it, may stay as they are.

If a value would be worth adjusting from the tuning panel, or a test needs to change it, it belongs in configuration. A limit that the code allocates to, such as a pool size, is a named constant that the schema uses as the setting's maximum, so the two cannot drift apart.

Safety margins that keep one setting consistent with another also stay in code. `DiscoveryDirector` places a travel cue between `light.cueNearDistance` and `cueFarDistance`, held inside `cueWithinEyeshine` (0.9) of the distance at which eyes catch the beam. `placement.ts` places a pause discovery where the torch settled after a long pause will be `settledMargin` (1.25) times the brightness that reveals it. These factors only keep a discovery where its eyes can be seen and where the torch can reveal it. Moving either of them to the other side of 1 would place discoveries that could never glint or never be revealed, so they are not a feel to tune.

The checks on what the visitor can see use a few sizes that describe a shape: how far above a shelter's bench its scenes play (`aboveBench`), how wide a gap between trunks shows them (`shelterSightRadius`), and how far above and below its spot an unmeasured body reaches (`bodyAbove` and `bodyBelow`), all in `placement.ts`. They follow the shelter and the models, so they stay in code too.

Three more constants tie behaviours to a setting or the screen rather than tuning a feel of their own:

| Constant | Value | Why it stays in code |
|---|---|---|
| `eyeshineFadeFrom` in `discoveries/reach.ts` | a third | It is a fraction of `light.eyeshineBrightness` (times a species' `findBrightness` where a discovery's eyes fade and its idle motion starts), and four behaviours share it: where eyes begin to fade, where ambient eyes are startled, where a model starts its idle motion, and what counts as dark when a pause discovery is placed. One constant keeps them in step; tuning `eyeshineBrightness` moves all four together. |
| `nearlyWidened` in `DiscoveryDirector` | 0.95 | Placement stops once the beam has almost finished widening in a long pause, because a discovery placed then could not emerge from the dark. It only says when the spring counts as settled. |
| `announceWithin` in `DiscoveryDirector` | 0.95 | A find is announced once it is this far or less from the middle of the screen, where 1 is the edge. It only keeps a discovery right at the edge from counting as seen. `discoveries.announceWait` sets the longest wait. |

## Files

| File | Purpose |
|---|---|
| `src/experience/config/schema.ts` | The zod schema. Single source of truth for shape, types, ranges and metadata. Values come from the JSON files. |
| `src/experience/config/experience.json` | Built-in defaults, edited by hand. Bundled at build time. |
| `src/experience/config/presets.json` | Quality presets and the reduced-motion layer. |
| `src/experience/config/resolveConfig.ts` | Validates and deep-merges the layers. |
| `src/experience/config/ConfigStore.ts` | Holds the layers and the resolved result for one mounted experience. |
| `src/experience/config/deepMerge.ts` | Merges and copies plain objects, and reads a value by its path. |
| `src/experience/config/settingPaths.ts` | Lists the settings that apply in a given way, and says whether a change needs a restart. |
| `src/experience/config/useConfigSelector.ts` | The hooks a component uses to follow a setting or the quality level. |
| `src/experience/config/detectQuality.ts` | Chooses the quality level a visit starts at, from the device. |
| `src/experience/config/QualityGovernor.ts` | Chooses the quality level from the frame rate while the forest runs. |
| `src/experience/config/qualitySteps.ts` | The level above and below each quality level. |
| `src/experience/config/urlParams.ts` | Parses the developer URL parameters. |

## The layer stack

Layers are merged in this order, later layers winning:

1. **Defaults**: `experience.json`.
2. **Quality**: `low`, `medium` or `high`, from device detection and then the adaptive performance monitor.
3. **Reduced motion**: applied when the visitor chooses Reduced in the Comfort settings, or follows their system and `prefers-reduced-motion` is set. `useReducedMotion` combines the two.
4. **Comfort**: the visitor's comfort settings from the Comfort panel: easy movement, cards that stay, and the Yowie, which "Startling scenes" turns off. The motion choice is not part of it, because it chooses whether layer 3 applies. `src/comfort/comfortStore.ts` saves them in the browser, `createRuntime` starts the forest with them, and `InteractiveForest` applies any change at once.
5. **Developer**: `?config=<json>` for any partial override, and the `?debug` tuning panel.

`?quality` is not a layer of its own: it chooses which quality preset fills layer 2 in place of device detection. `?seed` does not pass through the layers either; it seeds the simulation directly and takes precedence over `world.seed`.

Each layer is a deep-partial object. Arrays are replaced, not merged.

`experience.json` is the high quality level, so the `high` preset is empty and the `low` and `medium` presets set only what differs from the defaults. A preset never restates a default, and `config.test.ts` checks both rules. A setting that should differ between quality levels gets its high value in `experience.json` and a value in each lower preset that needs another.

Which quality preset is applied is not a setting, so it is not in the schema. `ConfigStore` holds it as its `qualityLevel` getter and in its state, beside the `reducedMotion` getter that says whether the reduced-motion layer is applied. A component that shows the level subscribes with `useQualityLevel(store)`. A `?config` that sets `quality.level` is reported as an unknown setting.

## Validation

- The defaults file must validate against the full schema. The unit tests fail if it does not.
- Every other layer is validated as a deep partial. Invalid values and unknown keys are reported once with `console.warn` and dropped, so a bad edit degrades to the default rather than blanking the site.

## Metadata

Each numeric or tunable leaf in the schema carries metadata through `.meta()`:

| Key | Meaning |
|---|---|
| `apply` | `ApplyMode.Live` (read every frame, takes effect immediately), `ApplyMode.Rebuild` (the parts that use it rebuild, such as instance counts or chunk contents) or `ApplyMode.Restart` (shapes something the running forest builds once, such as the trail or the textures, so the tuning panel restarts the forest to apply it) |
| `min`, `max`, `step` | Ranges for the tuning panel and for validation |

## Units

Every duration setting is in seconds, to match the simulation clock. Code converts to milliseconds only where a browser API needs them, such as `setTimeout`, a CSS duration or an event's `timeStamp`, and does so at that call. The music player's settings in `src/music/music.json` are outside this schema but follow the same rule, converting with `inMilliseconds`.

## Reading configuration

- Frame-loop code reads `configStore.current` by reference each frame.
- A component that builds geometry calls `useConfigSelector(store, (c) => c.trees.perChunk)`. It re-renders only when the selected value changes.
- A `Restart` setting is read once from `config.current` where it is used, as `Ground` and `Forest` read `textures.enabled`, never through `useConfigSelector`. A change to one restarts the forest, so a subscription would never fire. `restartSubscriptions.test.ts` checks this by running every selector against a proxy that records what it reads, helpers included. A capacity that combines a Restart setting with a `Rebuild` one, such as the timber per chunk, reads the Restart group once with `useMemo` and subscribes only to the `Rebuild` setting.
- A quality preset never sets a Restart setting, apart from `quality.textureSize`, which the store pins to the size the visit loaded. A quality step would otherwise change a Restart setting without a restart. `restartSubscriptions.test.ts` checks this too.
- `config.test.ts` checks the other two modes against the code. It builds a simulation, replaces its configuration, and runs it. A `Live` setting the simulation reads while it is built must be read again from the current configuration in later frames, and no frame may read a `Live` or `Rebuild` setting from the replaced one. A `Rebuild` setting must be subscribed to by a component or read by the simulation every frame. Each check lists the few settings that a part of the forest it cannot run, such as `GroundGrid`, reads every frame instead.
- The simulation core receives the store's `current` getter, not React context, so it stays React-free.

## Adding a setting

1. Add it to `schema.ts` with a range and metadata, using the helper for its type (`num`, `int`, `flag`, `colour` or `choice`). Every helper marks the setting `Live` unless `apply` says otherwise, so pass `ApplyMode.Rebuild` or `ApplyMode.Restart` when the setting is not read every frame. A pair with a minimum and a maximum goes in its group's `ordered()` list, whose keys are checked against the group.
2. Add the value to `experience.json`.
3. Read it in the consumer.
4. Describe it in the [Settings Guide](../guides/SETTINGS.md). The tuning panel shows that description as the setting's tooltip, and a test fails if a setting in the panel has no description there, so give it a row in a table whose last column is "Description".
5. Add or extend a test if it changes behaviour that the simulation tests cover.
