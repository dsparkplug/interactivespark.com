# Development Workflows

[← Back to the documentation](../README.md)

Working practices for Interactive Spark: the build and test loop, and debugging the experience.

Code style lives elsewhere:
- **[TypeScript / TSX Style](../conventions/TYPESCRIPT_STYLE.md)**: formatting, control flow, comments, naming, types.
- **[Rendering](../conventions/RENDERING.md)**: frame-loop and resource rules for `src/experience/`.
- **[Configuration](../conventions/CONFIGURATION.md)**: the layered settings and how to add one.
- **[Testing](../conventions/TESTING.md)**: Vitest and Playwright.
- **[UI](../conventions/UI.md)**: the DOM side, styling and tooling notes.

**Comments are one rule set for the whole repo.** [TypeScript Style → Comments](../conventions/TYPESCRIPT_STYLE.md#comments) applies to source, tests, CSS and config alike.

---

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Bun | 1.4 or later (`packageManager` pins 1.4.5) | The package manager and script runner |
| Node.js | 22.22.2 or later on 22, 24.15 or later on 24, or 26 and later, on PATH | Vitest, Playwright and the server tests run under Node. jsdom sets this floor, and the server tests need `node:sqlite`. `.node-version` names 24, which CI uses. |

`package.json` records both floors under `engines`. On an older Node, `bun run test` fails with errors that do not name the cause, so check `node --version` first.

You also need a browser with WebGPU for the full experience; the WebGL2 backend covers the rest. Before the first `bun run e2e`, install the test browsers once with `bunx playwright install chromium webkit`. On Linux, add `--with-deps` so the browsers' system libraries are installed too.

## The development loop

1. **Implement with tests.** Write tests alongside the change. Simulation and procedural code is tested first, because it is pure and fast to test.
2. **Lint and typecheck warning-free.** `bun run lint` runs with `--max-warnings 0`; `bun run typecheck` runs `tsc`. Warnings are never ignored. Fix the cause; suppress only on one line with a comment saying why.
3. **Run the suites.** `bun run test` for Vitest, `bun run e2e` for Playwright. `bun run check` runs lint, typecheck, the unit tests with coverage and the production build in sequence, and fails if coverage falls below the targets in [Testing](../conventions/TESTING.md).
4. **Check the feel.** For anything that changes the experience, run `bun run dev` and try it with the mouse, with touch emulation and with reduced motion.
5. **Update documentation.** Update the relevant doc under `docs/` and promote any durable rule into `docs/conventions/`.
6. **Commit.** Commit at sensible points, each leaving lint, typecheck and tests passing where practical. A commit message is three or four lines at most: a one-line summary in the imperative, then at most two or three short lines or bullets.

## Scripts

| Script | Does |
|---|---|
| `dev` | Vite dev server |
| `build` | Typecheck then production build into `dist/` |
| `preview` | Serve `dist/` locally |
| `lint` | ESLint, zero warnings allowed |
| `typecheck` | `tsc -b` with TypeScript 7, installed as `@typescript/native`. The `typescript` package stays at 6 for lint, until typescript-eslint supports 7. |
| `test` / `test:watch` / `test:coverage` | Vitest |
| `e2e` | Playwright smoke tests (builds and previews first, on port 4173 unless `E2E_PORT` sets another, so a second checkout can run them at the same time) |
| `assets` | Rebuild `src/experience/assets/files/` from `assets-source/` (see [Assets](ASSETS.md)) |
| `rig` | Rebuild a generated model's skeleton with Blender: `bun run rig <name>` (see [Assets](ASSETS.md#rigging-with-blender)) |
| `deploy` | From a clean `main` only: `check`, then the end-to-end tests (`e2e`, about four minutes, needing Playwright's Chromium and WebKit installed from the same terminal), then build the site into a temporary folder, upload it to Cloudflare Pages with Wrangler and raise the version's patch number |
| `check` | lint, typecheck, test, build |
| `images` | Regenerate the link preview image `public/og-image.jpg` from the live forest, and `public/apple-touch-icon.png` from the favicon (see [UI](../conventions/UI.md#page-metadata-and-search)) |
| `images:pages` | Redraw the link preview images of the pages that have their own, Forest Life and Bus Shelter Stories (see [UI](../conventions/UI.md#page-metadata-and-search)) |
| `flashes` | Step each effect that could flash one frame at a time at 60 frames a second, in headless Chromium, and measure it against WCAG's flash thresholds. Takes about 20 minutes; `bun run flashes yowie` runs only the scenes whose names contain the word. Run it after adding or changing a bright effect |
| `stats` | Print the usage statistics from the live D1 database; `--local` reads the local one (see [Analytics](ANALYTICS.md)) |
| `messages` | List and manage the messages sent from the contact page, and switch the email alerts; `--local` uses the local database (see [Contact Form](CONTACT.md)) |

## Debugging the experience

URL parameters on the home page. A value a parameter does not recognise, such as `?quality=hgh` or an empty `?seed=`, is reported in the console and ignored, so the page behaves as if the parameter were absent. The switches (`debug`, `test`, `eyeshine` and `threat`) are on when given without a value or with `1`, `on`, `true` or `yes`, and off with `0`, `off`, `false` or `no`.

| Parameter | Effect |
|---|---|
| `?debug` | A switch. Loads the tuning panel, the frame-rate monitor and the frame log. The monitor shows frames per second, CPU time and, where the device supports timestamp queries, GPU time per frame. The current quality level, which adaptive quality may change, is shown under it. The panel edits the developer configuration layer live, shows each setting's description from the [Settings Guide](SETTINGS.md) when you hover over its name, and can copy the changed values as JSON for pasting into `experience.json`. An edit the configuration rejects, such as a minimum raised above its maximum, is reported in the console each time and undone, and its control moves back to the value in effect, so the copied values never include it. The controls also follow a quality step and a restart, such as the one a change of motion setting makes. See [Debug telemetry](#debug-telemetry) for the console log. |
| `?seed=<n>` | Fixes the world seed, so the same forest appears. The discovery sequence repeats only at the same frame timing, because the simulation advances by each frame's length and placement retries draw from the same random stream |
| `?quality=low\|medium\|high` | Forces a quality preset and disables adaptive quality. Any other value is reported and leaves adaptive quality on |
| `?renderer=webgl\|auto` | `webgl` forces the WebGL2 backend. `auto`, like leaving it out, uses WebGPU where available, and three falls back to WebGL2 silently where it is not. Any other value, `webgpu` included, is reported and behaves like `auto` |
| `?config=<json>` | Merges a URL-encoded partial configuration into the developer layer, for sharing tuned settings or shortening pauses in tests. Invalid JSON, or JSON that is not an object such as `null`, is reported and applies nothing |
| `?analytics` | A switch. Sends usage statistics even from localhost or the dev server, for testing the endpoint with `wrangler pages dev` (see [Analytics](ANALYTICS.md)). `?analytics=0` leaves the usual rules in place, and any other unrecognised value is reported and does the same |
| `?preview=<type>\|all` | Shows discovery models on a lit grid instead of the forest, each with a red arrow along +X, the direction its head should point (see [Assets](ASSETS.md)). A single type stands in a row framed to fill the view. A name that is not a discovery type is reported in the console and the forest shows as usual |
| `?scale=<list>` | With `?preview=<type>`, shows one copy of the model per scale, such as `?scale=1,1.3,1.5`, for choosing a species' `scaleMin` and `scaleMax`. A part that is not a number from 0.1 to 10 is reported and dropped |
| `?eyeshine=0` | With `?preview`, turns off the eyeshine and other self-lit glows, so the model itself can be seen. Unlike the other switches, it is on when left out |
| `?threat` | A switch. With `?preview`, puts every model with a threat display, such as the red-bellied black snake, into full alarm, with a point standing in for the spark circling the models for it to follow |
| `?place=<type>` | Shows one discovery in the forest at a set spot, for looking at it where it lives. Whenever the spark is still and nothing else is on show, the discovery is placed at the spot, without any roll, interval or placement rule, and nothing else is placed at all. It starts hidden, so the torch still has to find it, and a bus shelter's scene still waits for the torch to light its inside. Once you travel on it leaves as usual, and the next stop places it again at the new spot. A type that stands on open ground stands at the spot itself, facing the camera; one that needs a trunk, branch or web takes the nearest of those to the spot. Combine it with `?seed` to see the same forest each time. A name that is not a discovery type is reported and places nothing |
| `?at=<ahead>,<side>` | With `?place`, the spot in metres ahead of where the camera comes to rest and to its right, negative for the left, such as `?at=8,-2`. Without it the spot is 6 m ahead and 3 m to the right, or 8 m ahead and 2.5 m to the right for a bus shelter, whose whole shelter must sit in the beam before its scene starts while staying clear of the trail. A bus shelter's spot is measured along the torch's beam, which is aimed along the trail, rather than the camera's view. A spot more than 40 m off, or not ahead of the camera, is reported and the default is used |
| `?test` | A switch. Exposes `window.__sparkTest` for Playwright: a read-only simulation snapshot, whether a discovery type's models have loaded, and `failNextFrame()`, which makes the next frame throw. Also skips the loading screen, turns off adaptive quality, and lets one frame advance up to 0.5 s of simulated time, so slow software-rendered browsers keep real time |

The active renderer backend is shown as `data-renderer` on the experience root element.

The bus shelter stories page (`/bus-shelter-stories`) opens only the stories of the shelter scenes this browser has found, and folds the rest away. Add `?all` to open every story, for checking them.

### Debug telemetry

With `?debug`, the frame log writes to the browser console once the loading screen lifts. Times are seconds since it lifted. There are four kinds of line:

| Line | Written when |
|---|---|
| `[frame] 83 ms at 45.2 s: moving, 182 m, discovery biker, boardwalk, +2 textures, gpu 9.1 ms` | A frame takes at least 50 ms and at least 2.5 times the average of the second before it, so it shows as a stutter. The line says what the forest was doing: the movement state, the distance travelled, any discovery, the bat, a jump, a boardwalk, new geometries or textures, and the GPU time of the latest frame measured. |
| `[frames] 12 fps over the second to 3.0 s at high quality, gpu 82.4 ms` | A whole second runs below `quality.lowerFps`. |
| `[quality] high → low at about 12 fps` | Adaptive quality changes the level. |
| `[discovery] nowhere found to place a pause discovery (3 so far)` | A pause's roll succeeded but nothing was placed before the pause ended or the beam finished widening, or a cue's roll found no spot. The counts are also in the test snapshot as `placementFailures`. |

A smooth run writes nothing after the first second or two. GPU time is missing on a device without timestamp queries: the `timestamp-query` feature on WebGPU, or the `EXT_disjoint_timer_query_webgl2` extension on the WebGL2 fallback.

A test that serves the built site needs a secure origin for WebGPU: `localhost` counts, but a made-up host such as `http://bench.local` does not, and silently falls back to WebGL2.

## Music

The music player lives in `src/music/` and is mounted in `SiteShell`, so it keeps playing across pages. It never starts by itself: the visitor presses the music icon. The selected track, the volume, the tunes found, the tunes found but not yet seen in the track list, whether Spotify last played a preview and whether Feck Off AI mode is on are kept in `localStorage` under `interactivespark-music`; clear that key to start again with every extra tune hidden.

### Tracks and unlocking

Tracks are listed in `src/music/catalogue.ts`. The first, unlocked track plays by default. Every other track starts locked and unlocks, one per gramophone the visitor reveals in the forest: the mp3s in the catalogue first, in order, then the Spotify playlist in random order. While the spark stays in front of the gramophone, a click, tap or Enter plays the new tune. When a tune finishes, another found tune follows at random, never the same one twice in a row; if only one tune has been found it plays again.

Spotify tracks get their ids from Spotify (`spotify-<id>`), so a visitor's found tunes survive a refresh, and a track removed from the playlist simply drops out of their list.

### Starting a track

- **Spotify's start deadline.** Once Spotify's script has loaded, Spotify must report playing within `spotifyStartTimeout` of the music being turned on, or the music is shown as off. A browser may refuse a start without a press, or a track may not be available in the listener's region. A track that a Bandcamp player beside it can play keeps the music on. Pressing play inside Spotify's own player afterwards turns the music back on.
- **Arrow keys in the track list.** A track chosen with the arrow keys starts after `keyboardSettle`, and shows as chosen meanwhile, so arrowing through the list does not start every track on the way. A click, a tap or the space bar on another track starts it at once.

### Adding tracks

- **Spotify tracks** come from the public playlist saved in `src/music/playlist.json`. Each has its Spotify id, title and artist, and `playlistSchema` checks the file.
- **A Bandcamp copy of a Spotify track** goes in `src/music/bandcamp.json`, keyed by the track's Spotify id from `playlist.json`, as `{ "albumId": <id>, "trackId": <id>, "url": "<track page>" }`. Leave out `albumId` for a single. Both ids are in the track page's source: the track id in the `bc-page-properties` meta tag and the album id in `data-tralbum`. The Share/Embed button's code also contains them. A track that was looked for and is not on Bandcamp is recorded as `null`, so it is not looked up again. A unit test fails while an entry's track is missing from the playlist.
- **An mp3:** re-encode it into `src/music/audio/` as shown in [Assets](ASSETS.md#music), and import it at the top of `src/music/catalogue.ts`. Add its id, title and artist to `fileTunes` in `src/music/tuneLabels.ts`, and its credit and the imported file to `fileTuneFiles` in the catalogue. The catalogue builds `fileTracks` from these. The track's position in `fileTunes` sets the order in which the mp3s unlock, and the first one is the default track. A track's id appears in the usage statistics, so it never changes once published. Add its credit to the table in [Assets](ASSETS.md#music) as well; the credits page picks every track up from the catalogue.

### Spotify previews and Bandcamp

Spotify decides whether each listener hears the full track or a preview. When its player reports a track of 30 seconds or less, the site takes it as a preview and offers a Spotify login (the player reloads when the visitor returns to the tab) or the track in the Spotify app, which on a phone usually plays it in full. From then on, a track with a Bandcamp copy still starts on Spotify, and Bandcamp's embedded player appears beneath it whenever Spotify's is on screen (`bandcampOffer` in the catalogue).

Bandcamp always plays full tracks but has no API, which shapes the rest:

- **Starting.** The visitor presses play inside Bandcamp's player, and the page sees the press only as focus moving into Bandcamp's frame. No event marks a move from Spotify's frame, so `BandcampEmbed` checks the focused element on a short interval while the page lacks focus.
- **Keyboard focus.** Focus that arrives by Tab is not a press, and a key pressed inside the frame cannot be seen. If that focus stays on the player for `bandcampFocusPause`, Spotify pauses (`makeWayForBandcamp`) while the music stays on, so a track started from the keyboard does not play over it.
- **Playing.** A press removes the Spotify player and turns the music on (`activateBandcamp` in the store) until the music stops or the track changes. Nothing follows when Bandcamp's track ends.
- **Stopping.** Turning the music off reloads the Bandcamp player to silence it, if it was pressed or took keyboard focus, or removes it when the track list is closed.
- **How long the offer lasts.** A preview moves on to another found tune when it ends, as any other does, so the Bandcamp offer lasts as long as the preview plays. The store remembers the preview, so the next visit offers Bandcamp straight away, and a later full-length Spotify report withdraws the offer.
- **Small screens.** When either side of the window is 480 pixels or less, the Bandcamp player and the preview note hide `playerCollapseDelay` seconds after Spotify reports playing, and a plus button beside the track list button brings them back (`usePlayerCollapse`). The frame stays loaded while hidden. They return for a new track or when the music stops, and they stay while focus is inside them or after Spotify has made way for keyboard focus.

### Trying it out

- Clear `spotifyPreview` in the saved state, or set it to `true`, to try either the Spotify or the Bandcamp path.
- To test an unlock quickly, load `?config={"discoveries":{"revealProbability":1,"minimumInterval":0}}` and preview the model with `?preview=music`.

## Discovery tally

The discovery tally at the bottom of the home screen counts each kind of discovery the visitor has revealed. It shows the largest counts first and as many as fit in one row between the controls guide and the links; when some do not fit, a "+" button opens a panel listing every discovery with large icons. It is kept in `localStorage` under `interactivespark-discoveries` by `src/experience/state/discoveryTallyStore.ts`, and the forest records each reveal in `SimulationDriver`. Clear the key, or press "Forget my discoveries" on `/privacy`, to start the tally again. That button also forgets the tunes found, through `forgetFound` in `src/music/musicStore.ts`, so the gramophone appears again; it keeps the volume and other music choices.

## Deployment

The site is published to Cloudflare Pages by direct upload with Wrangler, rather than through a Git integration. `bun run deploy` runs `scripts/deploy.mjs`, which runs `bun run check`, then `bun run e2e`, builds the site into a temporary folder, and then runs `wrangler pages deploy <folder> --project-name interactivespark --branch main --commit-hash <HEAD>`. Naming the branch makes every deploy a production one: without it, Wrangler takes the branch from git, and a deploy from any branch other than `main` becomes a preview at its own `pages.dev` address. The first run asks Wrangler to log in to the Cloudflare account and creates the project; attach the interactivespark.com custom domain in the Cloudflare dashboard afterwards.

The script deploys only from a clean checkout of `main`, so finish a release on a worktree branch by merging it into `main` and deploy from the checkout that has `main` checked out. It refuses a detached HEAD and any other branch, so two branches cut from `main` cannot publish the same version. The end-to-end tests hold the axe checks that the accessibility page says run before every release, so a deploy stops if any of them fails. They need Playwright's Chromium and WebKit installed from the terminal that deploys (`bunx playwright install chromium webkit`). The check and the tests take several minutes and the checkout can change meanwhile, so after the check and build and before the upload the script confirms that HEAD has not moved and the tree is still clean. If either changed, it stops without uploading. Any other build in the checkout, such as `bun run check` or `bun run e2e`, rewrites `dist/` and labels it as a development build. The deploy therefore builds what it uploads into a temporary folder of its own, which nothing else writes, and deletes it afterwards. The build copies `public/` whole, so the script also refuses to deploy while `public/` holds files that git ignores. The commit hash it passes to Wrangler is shown against each deployment in the Cloudflare dashboard, so a deployment can be traced to its commit. The checks are in `build/deployChecks.ts`, which is tested with a stand-in for git.

### The www redirect

The site lives at the bare domain, and a Redirect Rule in the Cloudflare dashboard (the interactivespark.com zone, under Rules) sends every `www` address there. It matches when the hostname equals `www.interactivespark.com`, builds the target with the dynamic expression `concat("https://interactivespark.com", http.request.uri.path)`, answers 301 and preserves the query string. The rule needs `www` to stay a proxied (orange cloud) DNS record, because a DNS-only record skips Cloudflare. It is a dashboard setting because `_redirects` cannot match on the host name. To check it, `curl.exe -sI "https://www.interactivespark.com/privacy?x=1"` should answer 301 with `location: https://interactivespark.com/privacy?x=1`.

### Version number

Every page except the home page shows the site's version, such as 1.0.4, in its bottom right corner. The `version` field in `package.json` holds the version that the next deploy will publish. To start a new series, edit the major and minor numbers by hand, for example to `1.1.0`.

The deploy script builds the site with that version, and after a successful upload it raises the patch number and commits `package.json` on `main` on its own. When `package.json` already had other changes, or the commit fails, it leaves the bump uncommitted, says so and exits with an error, so commit it by hand before the next deploy. Any build that does not come from the deploy script, including the dev server, shows the next version with `-dev` on the end.

`wrangler.toml` holds the Pages project's bindings, currently the `DB` binding for the analytics database. Once the file exists, Pages treats it as the source of truth for bindings, so add new ones there rather than in the dashboard.

Cache headers come from `public/_headers`. With no `404.html` in `dist`, Pages serves `index.html` for unknown paths and the app's own not-found page handles them.

---

[← Back to the documentation](../README.md)
