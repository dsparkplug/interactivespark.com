# Testing Conventions

Vitest is the primary framework, for deterministic logic, procedural generation, discovery selection and React UI. Playwright covers a small set of browser-level smoke tests. Three.js rendering internals are not unit-tested.

## Layout

| Kind | Location | Environment |
|---|---|---|
| Simulation, procedural, config, server, build | `*.test.ts` | Vitest `node` project; a file that needs the DOM opts into jsdom with a `// @vitest-environment jsdom` docblock |
| React UI | `src/**/*.test.tsx` | Vitest `dom` project (jsdom), setup in `src/test/setup.ts` |
| Browser smoke | `e2e/*.spec.ts` | Playwright against `vite preview`, with the production headers |

A class with a contract of its own gets a test file named after it, such as `TrailBuffer.test.ts`. Behaviour that comes from several classes working together lives in a topic file named after the behaviour, such as `attention.test.ts` or `track.test.ts`, which drive a whole `Simulation`. Helpers that more than one test file needs live in `src/test/`, and tests import them by relative path rather than through `@/`:

| File | Gives |
|---|---|
| `configs.ts` | `defaultConfig`, `withConfig(overrides)` (validated, like a real layer), and the `eagerConfig` and `cueingConfig` presets, which have no native plants. `eagerWithPlants` has them. `noPlants` leaves them out of any other configuration, because placing them is most of the work of building a chunk and coverage makes it many times slower. They change nothing else in a chunk, which `forestUnchanged.test.ts` checks, but a discovery is never placed behind one |
| `bareForestParams.ts` | `bareForestParams(search, overrides)`, the parameters for a whole runtime (`createRuntime` or `<InteractiveForest>`) without its native plants. Pass any configuration as overrides, not as `?config` |
| `frames.ts` | `frame`, `runFrames(seconds, step, done?)`, `runSimulation(simulation, seconds)` and `runUntil(simulation, seconds, done)`. Use these rather than writing a frame loop by hand |
| `guideSpark.ts` | `holdOnTrack`, `pointAway` and `travelThenPause`, which steer a simulation as a visitor would, and `steerOnTrack` for a single frame of `holdOnTrack` |
| `ground.ts` | `testTrail`, `testGround` (which takes a profile of the test's own) and `flatGround` |
| `plantColumns.ts` | `lineCrossesColumn(from, to, column)`, whether a line of sight passes through part of a plant |
| `trackPoints.ts` | `pointAlongTrack`, which finds a point on the trail as the track guide measures it, and `simulationTrack` for a simulation's own guide. `TrackGuide.nearestPoint` gives the trail point nearest a screen point |
| `forestChunks.ts` | `activeChunks(stream)`, the chunks a `ForestStream` holds, `generateBareChunk`, which generates a chunk without its native plants, and `emptyChunk(index, contents)`, a chunk with nothing in it but what the test fills in |
| `rigInput.ts` | `rigInput(overrides)`, a camera input looking along the trail |
| `stageDiscovery.ts` | `stageDiscovery(director, changes)`, the one place a test changes the director's read-only discovery to stage a scene |
| `seeds.ts` | `firstSeedThat`, for a test about what happens once something has been placed |
| `torchBand.ts`, `discoveryLight.ts`, `discoveryTypes.ts` | Discovery placement and lighting fixtures |
| `gltf.ts`, `visualFrame.ts` | A fake loaded model (`gltfOf`, `boxModel`, `skinnedModel`, and `completeModel(clipNames)`, which has every bone the code asks for) and a model's frame (`visualFrame`) |
| `lightNodes.ts` | `lightBuilder`, `nodesForLight`, `usesNode` and `sharingMaterial`, for checking what a light's node gives a material without a renderer |
| `evaluateNode.ts` | `evaluateNode(node, givens)` and `evaluateFloat`, which work out a TSL node on the CPU, so a test can compare a shader with the rule it copies. They throw on a node they do not know |
| `matchMedia.ts` | `stubMatchMedia(matches)`, which answers each media query from a rule. `setup.ts` answers no to every query, so a test calls it only for a query it needs to match |
| `bandcampCopies.ts` | `firstTrackWithCopy()`, the playlist track the handover tests use, for the end-to-end tests as well |
| `tracks.ts` | `handoverTrack` and `spotifyOnlyTrack`, so music tests look tracks up rather than naming them from the generated playlist |
| `patterns.ts` | `escapeRegExp` and `partsInOrder`, so a track title with brackets matches itself in an accessible-name query |
| `fakeAudio.ts`, `storage.ts`, `visibility.ts` | Stand-ins for Web Audio, storage and page visibility |
| `flushPromises.ts` | `flushPromises()`, which waits for the next task so that promises already settled have run, before a negative assertion. It does not wait for timers, and never resolves under fake timers |
| `frameLoads.ts` | `countLoads`, which counts the times a player's frame is loaded |
| `configSources.ts` | `selectedSettings`, the settings each `useConfigSelector` call in the app reads. It runs each selector from its source text, with the helpers its file imports, against `watchReads`, so a setting read inside a helper counts. It reads the selector's result in full too, because `useShallow` compares every field of it, so returning a whole group counts every setting in the group. A selector must be an arrow function that returns an expression and uses only its parameter and named imports from `src/` |
| `watchReads.ts` | `watchReads(config, onRead)`, a recording proxy that reports the path of every setting read through it |
| `timeouts.ts` | `slowTestTimeout`, the one longer timeout, for a test that coverage or a busy disk can slow past the default 5 seconds |

Every project also runs `consoleGuard.ts`, `networkGuard.ts` and `realTimers.ts` before each test file, and the `dom` project runs `setup.ts`. `consoleGuard.ts` fails a test that prints a warning or an error. A test that expects one replaces it with `vi.spyOn(console, "warn").mockImplementation(() => undefined)`; a test whose stand-in lacks something the code asks for should complete the stand-in instead. `realTimers.ts` puts real timers back after every test, so a test that fakes timers does not restore them itself.

## Structure

- **AAA**: separate Arrange, Act and Assert with blank lines, and with `// Arrange`, `// Act`, `// Assert` comments when the test is long enough to need them.
- **Names**: `describe("PointerTracker")` plus an `it` that reads as a behaviour sentence: `it("reports zero speed after the pointer stops for longer than the smoothing time")`.
- **One behaviour per test.** Several assertions are fine when they describe the same outcome.
- **A spy keeps references to its arguments, not copies.** The simulation passes the same input object on every tick, so `mock.calls` would show every call with the last tick's values. Copy the values a test needs inside the spy's implementation.
- **Coverage**: at least 80% on `simulation/`, `procedural/`, `config/`, `discoveries/` selection and placement, and `server/`. `bun run check` runs the suite once with coverage and fails below it, printing a summary; `bun run test:coverage` does the same with the per-file table. Both use the same timeouts as `bun run test`. Instrumentation makes the simulation tests several times slower, and the full run slows them further, so a test that takes more than about 2 seconds under coverage takes `slowTestTimeout` from `src/test/timeouts.ts` as its own timeout. Make a slow test cheaper first, by simulating no longer than its assertions need. Leave the native plants out unless the test looks at them, and don't cut the seeds or chunks a test samples just to save time. `maxWorkers` in `vite.config.ts` holds the suite to half the hardware threads, because more workers finish no sooner and slow each test enough to pass its limit. Cover the edge cases that matter for feel: hysteresis at the threshold, spring settling, cooldown expiry, empty candidate sets.
- Don't hard-code test counts in docs.

## Vitest does not typecheck

A green test run does not mean the code compiles. `bun run typecheck` is a separate script and is part of `bun run check`.

## Determinism

- Never use `Math.random()` or wall-clock time in code under test. Inject a seeded random stream and pass `dt` explicitly.
- Simulation tests drive time by calling `tick(dt)` in a loop. They never sleep.

## React UI tests

- Create one `userEvent.setup()` per test in `beforeEach`, not the default export. Don't pass `delay: null`.
- After an interaction, assert with `await waitFor(() => expect(…))` or a `findBy…` query, never a bare `expect`. A bare assertion passes on a fast machine and fails on a slow CI agent.
- Use `userEvent.paste` for bulk text; keep `type` for a few characters.
- Never synchronise with a fixed sleep. If you must poll, poll to a deadline.
- Effects that fetch need a `cancelled` guard so a late result after unmount doesn't set state. Without it Vitest can exit non-zero even when every test passes.
- Every test project installs a network guard (`src/test/networkGuard.ts`) that throws on any unmocked request. Mock every module that talks to the network.
- Tests that render routes mock `InteractiveForest` itself. Test the shell, overlay and announcer, not the scene. The renderer fallback is covered end to end, in `e2e/smoke.spec.ts`.
- Raising `testTimeout` is not a fix for a flaky test. Find the race.

## Process-global state

If a test changes global state (`matchMedia`, `localStorage`, `window` properties), isolate it with `vi.stubGlobal` and the automatic `unstubGlobals` reset, rather than restoring by hand.

## Playwright

- **Import `test` and `expect` from `e2e/fixtures.ts`**, not from `@playwright/test`. Its automatic `pageErrors` fixture fails any test that leaves an uncaught page error; a test that forces one removes it from the list after checking it. Its automatic `consoleWarnings` fixture fails a test whose `?config` was refused or partly ignored, or any of whose URL parameters was ignored, or whose page could not load a model or texture, find a model's bone, or find the node for the torch's light, so a renamed setting cannot leave a test running on the defaults and a three upgrade cannot leave the forest dark. It matches the beginnings listed in the `SetupWarning` enum (`src/types/SetupWarning.ts`), and each such warning is written from its entry there, so a new setup warning needs an entry of its own. Its automatic `policyViolations` fixture fails a test in which the Content-Security-Policy blocked anything. `vite preview` sends the production headers from `public/_headers`, so this catches a policy that would break the live site. Shared helpers live there too: `seedMusic`, `handoverTrack`, `sparseForest` (the configuration for a test that loads the forest), `waitForFrames` and `showStaticScene`, which leaves the browser without WebGL so that a test of the overlay has nothing to render.
- **Assertions wait up to 15 seconds**, set once as `expect.timeout` in `playwright.config.ts`, so don't pass a timeout to a single assertion unless it needs longer.
- **Load with `?seed=<n>&test`** so layout is deterministic and the debug snapshot is exposed on `window.__sparkTest`. The one exception is a test of the loading screen, which loads without `test` because test mode skips the screen.
- **Assert on state, not pixels**: the debug snapshot (movement state, travel distance, the torch's glow and beam, placed discovery) and DOM attributes such as `data-renderer`.
- **Force the WebGL backend** (`&renderer=webgl`) unless the test is specifically about WebGPU, because headless WebGPU support varies between machines and browsers.
- Use `expect.poll` or `toHaveAttribute` with Playwright's auto-waiting rather than `waitForTimeout`.
- The smoke suite covers startup, renderer initialisation and its fallback, interaction, responsive layout, reduced motion and routing. Keep it small, because every test that loads the forest renders it in software. A test may poll for up to 30 seconds, which the cue test needs to steer the torch onto a moving cue in software. The gramophone test may wait up to 60 seconds for its model, because every discovery model is drawn once out of sight, one at a time, with the gramophone's last. Test mode skips the loading screen, so its shaders are not compiled side by side. With two workers this took 25 to 31 seconds in December 2026, and it grows with each new model, even though only the gramophone can appear. The test timeout is 120 seconds, except that the gramophone test has 150 seconds in all, because it may need several pauses, and the loading test allows 120 seconds for loading alone.
- **Accessibility.** `e2e/accessibility.spec.ts` runs axe (`@axe-core/playwright`) against WCAG 2.2 A and AA and axe's best practices, through `accessibilityViolations` in `e2e/fixtures.ts`, which leaves out third-party frames. It checks every listed page and the not-found page in both themes, the home overlay with each panel open over the static fallback scene, and the overlay over the running forest with the Ride button. The reveal test checks the recent cards panel too. A new page or panel gets a check there. axe cannot judge text over the forest's canvas, so the overlay's contrast still rests on the halo and the tokens (see [UI.md](UI.md#styling)).
- **Manual checks before a release that changes the overlay or the forest's controls:** play with the keyboard alone; play with NVDA and Firefox on Windows and with VoiceOver on an iPhone, checking that the forest passes the keys through and that discoveries and cues are read; zoom the text pages to 200%; and look at the home page and a text page in Windows high-contrast mode.

### Projects

| Project | Browser | Runs |
|---|---|---|
| `desktop` | Chromium, 1280×800, mouse | Every test not tagged `@mobile` |
| `mobile` | Chromium as a Pixel 7 with touch, 412×839 | Every test not tagged `@desktop` |
| `iphone` | WebKit as an iPhone 15 | Only `e2e/iphone.spec.ts` |

- An untagged test runs on both `desktop` and `mobile`. Tag a test `{ tag: "@desktop" }` or `{ tag: "@mobile" }` when it needs that device's input, or when it does not depend on the device and is too slow to run twice.
- Never use `test.skip(isMobile)`, which lists the test as skipped on the other device.
- The `iphone` project is for behaviour where Safari may differ from Chromium, such as focus moving into a tapped frame. It loads `/credits`, stands in local pages for third-party players, and aborts every other request that leaves the site, so it needs no network.

### Software rendering

Headless Chromium renders WebGL on the CPU with SwiftShader, at a few frames per second, and each browser spreads its work across every core. `playwright.config.ts` turns SwiftShader on and runs two workers for that reason, or one on GitHub, whose machines have four threads. The rules below follow from it, and code comments about slow rendering in the end-to-end tests refer here.

- **Interaction tests load `&quality=low`** and shorten the pause thresholds with `&config=`, and every mouse move costs a frame, so keep moves few and large. Compare against values measured during the test (such as the radius while moving), not against the first reading, because test mode advances time quickly.
- **A slow frame advances the simulation by up to half a second**, so a test that moves the mouse while it waits can travel several metres between checks and pass what it is waiting for. Rest the pointer on the trail instead (raise `travel.restDelay` so it keeps travelling) and poll the snapshot with a short interval. When the test must stop at a particular place, such as near a discovery cue, lower `travel.maxSpeed` and stop by the distance in the snapshot.
- **Rendering the forest can hold up the page's main thread for several seconds** when the machine is busy, so events, effects and `page.evaluate` all wait. A test that does not need the forest, such as one about the music player, loads `/credits` instead.
- **Anything decided per metre travelled depends on the frame rate**, because a slow frame carries the traveller further before the test reacts. Discovery cues are rolled per metre, so a test about a pause discovery sets `cueProbability` to 0, or a cue waiting ahead can block it. A few stretches of the trail also have nowhere for a discovery to stand, so such a test travels slowly and pauses soon after it starts. That is not enough for a test that needs one particular species. The placement rules leave a gramophone one candidate spot at a good stop and none at many others, so in the browser a run could fail at six stops in a row. Such a test loads `?place=<type>`, which puts the discovery beside the trail at every stop while the torch still has to find it, as the gramophone test does. It travels on and pauses again if the beam finishes widening with nothing found. A discovery that the torch must reveal also needs the pauses at their usual lengths, because after the shortened ones the beam widens before the director has had time to place one.
- **A click is measured in wall-clock time** from the event timestamps, and a slow frame can finish what the test waits for within a click's length. A test that holds a button polls `performance.now()` in the page until the hold outlasts `input.clickMaxDuration` before releasing it.
- **The first frames can stop for about 20 s.** Once a few frames are drawn, the main thread can be held up for 9 to 18 s, most likely by compiling the forest's shaders in software. With only four threads, the lean forest stops for as long. `waitForFrames` therefore allows 60 s rather than the usual 15 s, and the start-up test, which draws at full quality, calls `test.slow()`. To imitate GitHub's machines, limit every process of the run to four threads, and keep doing so while it runs, because Chromium's GPU process lifts a limit it inherits.
- **Unmounting the forest blocks the page until the renderer catches up.** Losing the WebGL context waits for every queued shader compile and frame, which takes several seconds after each mount. A test that remounts the forest, or leaves it for another page, loads the lean forest in a small viewport and runs on one project only.
- **Each Playwright version brings its own Chromium, which can draw the forest at a different speed.** Between 1.64.1 and 1.66.1 the full-quality start-up test went from about 9 to 20 seconds, while the lean forest tests got about twice as fast. Before upgrading, run `bunx playwright test -g "starts and initialises the renderer|coasts to a stop" --project desktop` a few times on each version, then the whole suite. Each upgrade also needs `bunx playwright install chromium webkit`.
