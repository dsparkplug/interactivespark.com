# Settings Guide

Every tunable value in the forest lives in configuration rather than in code. This guide explains each setting, its default, its range and what changing it does. For how the configuration system works internally, see [Configuration conventions](../conventions/CONFIGURATION.md).

## How to change settings

There are three ways, from most permanent to most temporary:

1. **Edit the defaults** in `src/experience/config/experience.json`. This is the permanent home of every value. The range in this guide is enforced: a value outside it is rejected with a console warning and the previous layer's value is used instead. The same happens to both values of a minimum and maximum pair when the minimum is the larger.
2. **Use the tuning panel.** Open the site with `?debug`. Every setting appears in a folder named after its group, and changes take effect immediately. Hovering over a setting's name shows its description from this guide. When you are happy, press "Copy overrides" and paste the JSON into `experience.json` (merging it into the matching groups).
3. **Override in the address bar.** `?config=` takes URL-encoded JSON containing only the values you want to change, for example `?config={"discoveries":{"revealProbability":1}}`. This is handy for sharing a tweak or testing one idea.

Some settings are marked **⟳**. These rebuild part of the scene when they change (instance counts, geometry, chunk layout), so expect a brief pause in the tuning panel. Settings marked **↻** shape what the forest builds once at the start, such as the trail, the ground and the textures, so changing one in the tuning panel restarts the forest with all your edits kept, and the spark goes back to the start of the trail. All other settings take effect on the next frame.

### Layers

Values are combined in this order, each layer overriding the one before:

1. The defaults in `experience.json`.
2. The quality preset for the current quality level (see [Presets](#presets)).
3. The reduced-motion preset, when the visitor chooses Reduced in the Comfort settings, or follows their system and the system asks for reduced motion.
4. The visitor's comfort settings from the Comfort panel: easy movement, cards that stay, and the Yowie when startling scenes are off.
5. Developer overrides: `?config` and the tuning panel.

`?quality` is not a layer of its own: it chooses which quality preset fills layer 2. `?seed` seeds the forest directly and takes precedence over `world.seed`.

So if a value in `experience.json` seems to have no effect, check whether a preset overrides it.

### Units

- Distances and sizes are in **metres**. The camera is 1.15 m above the ground, so a 1.5 m kangaroo is a little taller than eye level.
- Times are in **seconds**. Every duration setting uses seconds, to match the simulation clock.
- **Screen units** measure pointer positions and movement: the screen is 2 units wide and 2 units tall, so moving the pointer from one edge to the other at a steady pace over one second is a speed of 2.
- **Rates** (expand, contract, follow, acceleration) are spring frequencies. Higher is faster and snappier; lower is slower and softer. Roughly, a rate of 2 settles in about two seconds.
- Colours are `#rrggbb` hex strings.

## Common adjustments

| I want to... | Change |
|---|---|
| See more discoveries | Raise `discoveries.revealProbability` towards 1, lower `discoveries.minimumInterval`, and lower the per-species `cooldown` values. |
| See more or fewer glinting eyes ahead while travelling | Raise or lower `discoveries.cueProbability`. |
| See a particular animal more often | Raise its `weight`, lower its `cooldown`, or disable others with `enabled: false`. |
| Light tree animals better | Lower `discoveries.trunkAnchorHeight` and `discoveries.branchAnchorMaxHeight` (both ⟳). |
| Make the light widen faster after stopping | Lower `movement.shortPause`, `mediumPause` and `longPause`, or raise `light.expandRate`. |
| See further ahead while travelling | Raise `light.beamRange.moving` or `light.fullDistance`, or try `light.decay` at 1 with a lower `light.beamIntensity`. Raise `light.beamAngle.moving` for a wider beam. |
| Make the light round the spark reach further | Raise the `light.glowRadius` values. |
| Travel more slowly or calmly | Lower `travel.maxSpeed`. |
| Make it easier to keep travelling | Raise `travel.trackInner` and `travel.trackOuter`, so the pointer can stray further from the trail. |
| Make bends stop you unless you follow them | Raise `travel.trackNear`, so only the trail further ahead counts. |
| Come to rest sooner when the mouse is left alone | Lower `travel.restDelay` and `travel.restEase`. |
| Stop more quickly when holding the mouse button or Space | Raise `travel.brakeDeceleration`. |
| Back up further or faster while braking | Raise `travel.reverseLimit` (at most 15) or `travel.reverseSpeed`. Set `reverseSpeed` to 0 to turn backing up off. |
| Move forward faster or slower with a drag up while braking | Change `travel.dragForwardSpeed`. Set it to 0 to turn the drag up off, so it only brakes. |
| Glide closer to a discovery before stopping | Raise `travel.approachViewEdge`, or lower `travel.approachStandoff` to stop with the spark nearer the discovery. Raise `travel.approachSpeed` for a quicker glide. |
| Make it easier to look at a discovery beside the trail | Raise `movement.investigateRadius` and `movement.investigateTimeout`, raise `discoveries.departGrace`. |
| A brighter or darker scene | `light.glowIntensity` values and `light.beamIntensity` for the spark's light, `light.ambientIntensity` and `light.moonIntensity` for the rest, `atmosphere.fogDensity` for how quickly things fade with distance. |
| A denser or sparser forest | `trees.perChunk`, `grass.perChunk`, `rocks.perChunk` (all ⟳). |
| Less glow | Lower `postprocessing.bloomStrength` or raise `postprocessing.bloomThreshold`. |
| The same forest every time | Set `world.seed` to a number, or use `?seed=42`. |

## World

| Setting | Default | Range | Description |
|---|---|---|---|
| `world.seed` | `null` | 0–4294967295, or null | Seed for every random choice: trail, trees, discoveries. `null` picks a new forest on each visit. `?seed=` overrides it. |

## Input

| Setting | Default | Range | Description |
|---|---|---|---|
| `input.velocitySmoothing` | 0.12 | 0.01–1 | Time in seconds over which pointer speed is averaged. Higher values ignore small jitters but react more slowly to starting and stopping. |
| `input.touchSensitivity` | 1.6 | 0.2–5 | How far the spark moves for a given finger drag. On touch screens the spark moves relative to the drag rather than sitting under the finger. It also sets how far a two-finger drag must go to reach full speed when moving forward or backing up under the brake. |
| `input.keyboardSpeed` | 0.9 | 0.1–3 | Screen units per second that the arrow keys move the guide point. |
| `input.tapMaxDistance` | 12 | 0–60 | A touch that moves less than this many pixels counts as a tap (which sends a pulse). A single touch that begins at a stop holds the traveller still until it has moved this far. |
| `input.tapMaxDuration` | 0.25 | 0.05–1 | A touch shorter than this many seconds counts as a tap. |
| `input.clickMaxDuration` | 0.25 | 0.05–1 | A mouse press or Space press shorter than this many seconds counts as a click, which sends a pulse when it is released. A longer press only brakes. |
| `input.edgePointerDistance` | 100 | 0–400 | The mouse cursor is hidden over the forest. Within this many pixels of an edge of the window, a tiny spark marks where the cursor is, so you can see it while the main spark trails behind. It is fully shown in the outer half of this distance and fades out across the inner half. 0 turns it off. |
| `input.edgePointerBottomDistance` | 360 | 0–600 | The same distance for the bottom edge, where the overlay's buttons sit. It is fully shown within half of it, which reaches the Ride button, so the visitor can see where the cursor is while aiming at a button. |
| `input.edgePointerSize` | 7 | 2–30 | Diameter in pixels of that tiny spark. It takes its colours from `spark.coreColour` and `spark.haloColour`. |

## Movement and pausing

These decide when you count as moving or paused, which drives travel, the light and discoveries. They work on the track factor (see [Travel and camera](#travel-and-camera)), which is 1 while the pointer is over the trail ahead and 0 when it points away from it.

| Setting | Default | Range | Description |
|---|---|---|---|
| `movement.moveFactor` | 0.35 | 0.01–1 | Track factor at or above which you count as moving, and the pause clock resets. |
| `movement.stillFactor` | 0.15 | 0–1 | Track factor at or below which the pause clock runs. Between this and `moveFactor` the clock holds, so a pointer near the edge of the trail neither starts travel nor resets the pause. May not exceed `moveFactor`. |
| `movement.shortPause` | 0.5 | 0.05–5 | Seconds of stillness before the first stage of the light's expansion. |
| `movement.mediumPause` | 1.5 | 0.1–10 | Seconds before the second stage. The three pauses must be in order, short to long. |
| `movement.longPause` | 3 | 0.2–20 | Seconds before the light reaches its full extent. |
| `movement.investigateRadius` | 0.28 | 0–1 | How close (in screen units) the pointer must be to a discovery to count as looking at it. Looking at a discovery caps the track factor at `investigateFactor`, so you glide towards it (see `travel.approachSpeed`) rather than travelling on. A discovery slides outwards on screen as you approach, so a pointer that was on it keeps counting as on it until you move the pointer. |
| `movement.investigateDistance` | 10 | 0–60 | A discovery within this many metres of the spark counts as looked at whenever the pointer is on it, even if the pointer was already there when the discovery came under it. A farther one counts only once you move the pointer onto it, away from the trail itself. Far down the trail a discovery often sits where a pointer following the trail already is, so without this rule following the trail would slow you to the glide. Raise it to stop for discoveries on the trail sooner; 0 makes every discovery need the pointer moved onto it. |
| `movement.investigateFactor` | 0 | 0–1 | The highest track factor allowed while looking at a discovery. 0 leaves only the glide towards it (see `travel.approachSpeed`). |
| `movement.investigateTimeout` | 6 | 0.5–60 | Seconds of looking at a discovery beside the trail, once the glide towards it has ended, before it is dismissed and you travel on. While you still point at it you stop `travel.approachStandoff` short of it rather than passing through it. It is also dismissed once it has been revealed and you move the pointer back down the trail. A pointer left resting over the trail does not dismiss it. |

## Light

The spark's light is a torch. It has a small glow round the spark, and a cone of light thrown from the spark towards the pointer that fades with distance like a real torch. Until you first move the pointer, the beam points down the trail. Pausing widens and shortens the beam and widens the glow, like a zoom torch turned from spot to flood. Travel cues, the discoveries found on pausing, the eyes in the dark and idle motion all follow it. The snake's threat display follows the spark's distance instead. Distances are in metres.

| Setting | Default | Range | Description |
|---|---|---|---|
| `light.outline` | false | on or off | With `?debug`, outlines the torch on the ground: blue for the beam and yellow for the glow. Tick it in the tuning panel to see the torch's shape. |
| `light.glowRadius.moving` | 2 | 0.5–30 | Metres from the spark to the edge of the glow round it while moving. Several discovery and ambient rules are measured as multiples of the glow's current radius. |
| `light.glowRadius.shortPause` | 3 | 0.5–30 | The glow after a short pause. |
| `light.glowRadius.mediumPause` | 4.5 | 0.5–30 | The glow after a medium pause. |
| `light.glowRadius.longPause` | 6.5 | 0.5–30 | The glow after a long pause. |
| `light.glowIntensity.moving` | 1.6 | 0–200 | Brightness of the glow while moving. |
| `light.glowIntensity.shortPause` | 1.8 | 0–200 | Brightness of the glow after a short pause. |
| `light.glowIntensity.mediumPause` | 2.1 | 0–200 | Brightness of the glow after a medium pause. |
| `light.glowIntensity.longPause` | 2.4 | 0–200 | Brightness of the glow after a long pause. |
| `light.glowColour` | `#ffae5c` | colour | The glow's colour. |
| `light.core` | 0.55 | 0–0.95 | The part of the glow at full strength. Beyond it the glow fades to nothing at its edge. Higher gives a harder edge. |
| `light.beamAngle.moving` | 30 | 5–120 | The beam's full width in degrees while moving. |
| `light.beamAngle.shortPause` | 40 | 5–120 | The beam's width after a short pause. |
| `light.beamAngle.mediumPause` | 55 | 5–120 | The beam's width after a medium pause. |
| `light.beamAngle.longPause` | 70 | 5–120 | The beam's width after a long pause, like a zoom torch turned to flood. |
| `light.beamRange.moving` | 40 | 2–80 | How far the beam reaches while moving. It fades to nothing smoothly at this distance. It is also how far away a discovery's eyes still catch the light, and a cue that has not been revealed leaves once it is further away than this. That distance stays fixed when the beam shortens on pausing. |
| `light.beamRange.shortPause` | 20 | 2–80 | The beam's reach after a short pause. |
| `light.beamRange.mediumPause` | 18 | 2–80 | The beam's reach after a medium pause. |
| `light.beamRange.longPause` | 16 | 2–80 | The beam's reach after a long pause. |
| `light.beamIntensity` | 60 | 0–2000 | Brightness of the beam within `fullDistance`. It is set higher than the glow because the beam fades quickly with distance. |
| `light.beamSoftness` | 0.6 | 0.05–1 | How much of the beam's width fades out towards its edge. Low gives a hard-edged spot; 1 fades all the way from the middle. |
| `light.fullDistance` | 4 | 0.5–20 | The beam is at full strength up to this distance from the spark, then fades. Raising it brightens the far end without making the near ground any brighter. |
| `light.decay` | 2 | 0–3 | How fast the beam fades beyond `fullDistance`. 2 is a real torch, where twice as far is a quarter as bright. 1 reaches much further for the same near brightness, so lower `beamIntensity` to about a quarter when trying it. |
| `light.aimDistance` | 15 | 2–60 | Metres ahead of the spark at which the middle of the beam meets the ground, which tips the beam down slightly. |
| `light.aimHeight` | 0.5 | -2–4 | Metres above the ground the middle of the beam passes at `aimDistance`. Lower tips the beam further down. |
| `light.turnRate` | 3 | 0.1–20 | How quickly the beam turns to follow the pointer. Lower makes it lazier. |
| `light.height` | 0 | 0–4 | Metres above the spark the torch sits. At 0 the light comes from the spark itself. To light the ground ahead from higher up, raise `spark.minHeight` or this. |
| `light.beamColour` | `#ffc285` | colour | The beam's colour. |
| `light.expandRate` | 1.1 | 0.05–20 | How quickly the glow and the beam widen when you pause. |
| `light.contractRate` | 2.2 | 0.05–20 | How quickly they narrow again when you move. Keeping it faster than `expandRate` makes darkness close in briskly. |
| `light.flicker` | 0.06 | 0–0.5 | Gentle random flicker of the glow, as a fraction of its brightness. |
| `light.ambientIntensity` | 0.08 | 0–2 | Faint sky light over everything, which keeps silhouettes readable beyond the torch. |
| `light.ambientColour` | `#6d7fa8` | colour | Colour of that sky light. |
| `light.moonIntensity` | 0.3 | 0–3 | Strength of the moonlight, which rims trunks and animals from the moon's direction. |
| `light.moonColour` | `#9fb2d9` | colour | Colour of the moonlight. |
| `light.cueNearDistance` | 15 | 1–80 | The nearest a travel cue is placed to the spark, in metres, and never inside the glow. |
| `light.cueFarDistance` | 30 | 1–80 | The farthest a travel cue is placed from the spark, in metres. It is held inside 90% of `light.beamRange.moving`, which is how far eyes catch the torch. May not be less than `light.cueNearDistance`. |
| `light.eyeshineBrightness` | 2 | 0.1–200 | How brightly the torch must light any part of an animal's body to put its eyes out, in the same units as `light.glowIntensity` and `light.beamIntensity`. Eyes start to fade at a third of this, and a model plays its idle motion from there. The eyes in the dark with no animal vanish, and never appear, where the torch is a third this bright. At the default the beam puts eyes out within about 20 m and starts to fade them from about 28 m, and the glow alone puts them out after a long pause, since it reaches 2.4. Raise it if you see eyes too rarely, or lower it if eyes stay lit on a body you can see. It is also the brightness that reveals a discovery, once the torch lights every part of its body this brightly, so its eyes go out first and it counts as found once all of it shows. A species' `findBrightness` raises both levels for that species. A discovery found on pausing is placed in the dark just beside the moving beam, where the beam widening during a long pause will light all of its body at least a quarter more brightly than this, and where the light the pause before its species' `minimumPause` does not reveal it yet. Because of that quarter, a pause can bring only the self-lit tent once this is above four fifths of the brighter of `light.beamIntensity` and `light.glowIntensity.longPause`, and in practice a little before that, so `beamIntensity` at 0 leaves only the tent too. |
| `light.threatFullDistance` | 6 | 0–40 | How close the spark must be to the red-bellied black snake, in metres, for it to be fully reared. The glide stops about 5.5 m from a snake, so gliding up to one rears it fully. May not be more than `light.threatDistance`. |
| `light.threatDistance` | 10 | 0–40 | How close the spark must come to the snake, in metres, before it starts to rear. The beam shows the snake from much further off, so it lies still while you see it and rears as you approach. |

## Spark

| Setting | Default | Range | Description |
|---|---|---|---|
| `spark.followRate` | 9 | 0.5–40 | How tightly the spark follows the pointer. Lower values make it drift lazily behind. |
| `spark.distance` | 2 | 1–15 | Metres in front of the camera that the spark flies while travelling, far enough ahead to light the trail. |
| `spark.stillDistance` | 1 | 0.5–15 | Metres in front of the camera that the spark settles at when the visitor stops, so its light and anything found while paused are nearer and easier to see. It stays at the same point on screen, sliding along the line through the pointer. May not be more than `spark.distance`, so in the tuning panel raise `spark.distance` first, or the higher value is rejected and the slider moves back. |
| `spark.distanceSpeed` | 3 | 0.1–20 | Travel speed, in metres per second, at which the spark is fully out at `spark.distance`. Below it the spark eases back towards `spark.stillDistance`. |
| `spark.distanceRate` | 2 | 0.1–20 | How quickly the spark moves between the two distances, as a spring rate. Lower is gentler. |
| `spark.minHeight` | 0.3 | 0.05–3 | The spark never drops closer to the ground than this. A native plant that reaches higher than this above its ground, apart from the grass-like kangaroo grass, mat-rush and flax lily, keeps `plants.sparkClearance` from the trail rather than `plants.trailClearance`, so changing it places the plants again. |
| `spark.wanderAmplitude` | 0.04 | 0–0.5 | Metres of gentle drifting, so the spark feels alive even when the pointer is still. |
| `spark.wanderFrequency` | 0.7 | 0–5 | Speed of that drift. |
| `spark.coreSize` | 0.05 | 0.005–0.5 | Size in metres of the bright centre. |
| `spark.coreIntensity` | 9 | 0.5–40 | Brightness of the centre. Values above 1 feed the bloom glow. |
| `spark.coreColour` | `#fff1d0` | colour | Colour of the centre. |
| `spark.haloSize` | 0.55 | 0.05–3 | Size in metres of the soft halo. |
| `spark.haloOpacity` | 0.55 | 0–1 | Strength of the halo. |
| `spark.haloColour` | `#ff9a3c` | colour | Colour of the halo. |
| `spark.trackGlowInner` | 0.03 | 0–1 | Screen distance from the centre of the trail within which the spark glows fully, measured like `travel.trackInner`. The glow shows the visitor where to point to keep travelling, and fades while the pointer is left at rest. |
| `spark.trackGlowOuter` | 0.1 | 0.005–1 | Screen distance from the centre of the trail at which the glow begins. Keep it within `travel.trackInner` so the glow means full speed. May not be less than `trackGlowInner`; equal to it, the glow switches on and off at once and the glint flashes at every crossing. |
| `spark.trackGlowRate` | 8 | 0.5–30 | How quickly the glow follows the pointer towards and away from the centre. |
| `spark.trackGlowColour` | `#ff9a3c` | colour | The colour the halo turns towards at the centre of the trail. It matches `haloColour` by default, so only the brightness changes; a paler colour makes the centre stand out more. |
| `spark.trackGlowBoost` | 0.5 | 0–3 | Extra brightness at the centre, as a fraction of the normal brightness. |
| `spark.trackGlowGrow` | 0.1 | 0–1 | Extra size at the centre, as a fraction of the normal size. |
| `spark.trackSparkle` | 0.3 | 0–3 | Strength of the brief twinkles at the centre. Set to 0 for a steady glow. The reduced-motion layer sets it to 0. |
| `spark.trackSparkleRate` | 3 | 0.5–20 | Speed of the twinkling. |
| `spark.trackGlint` | 1.5 | 0–5 | Brightness of the flash each time the pointer reaches the centre of the trail. It rearms once the pointer strays beyond `trackGlowOuter`. A pointer that has rested or left the window does not flash, even when the trail sweeps under it. Set to 0 to turn it off. |
| `spark.trackGlintRate` | 4 | 0.5–20 | How quickly that flash fades. |

## Trail

The glowing ribbon the spark leaves behind, which sinks to the ground as it fades.

| Setting | Default | Range | Description |
|---|---|---|---|
| `trail.maxPoints` ⟳ | 120 | 8–512 | Maximum points in the ribbon. More gives longer, smoother trails at a small cost. |
| `trail.lifetime` | 1.6 | 0.1–6 | Seconds before a point of the trail fades away. |
| `trail.minSpacing` | 0.04 | 0.005–1 | Metres the spark must move before a new point is laid. |
| `trail.widthMin` | 0.003 | 0.001–0.3 | Width in metres of trail laid while moving slowly. |
| `trail.widthMax` | 0.014 | 0.001–0.5 | Width of trail laid while moving fast. |
| `trail.intensityMin` | 1.2 | 0–20 | Brightness of slow trail. |
| `trail.intensityMax` | 4.5 | 0–40 | Brightness of fast trail. |
| `trail.speedForMax` | 2.5 | 0.1–10 | Pointer speed (screen units per second) that gives the widest, brightest trail. Trail laid while still is invisible. |
| `trail.sinkTime` | 0.9 | 0.05–5 | Seconds for the trail to settle from the spark's height to the ground. |
| `trail.groundOffset` | 0.04 | 0–0.5 | Metres above the ground where the settled trail lies. |
| `trail.colour` | `#ffb661` | colour | Colour of the trail. |

## Travel and camera

You travel by pointing down the trail. Each frame the trail between `trackNear` and `trackFar` metres ahead is projected onto the screen, and the pointer's distance from it gives the **track factor**, from 1 over the trail to 0 away from it. Pointing into the forest therefore slows you to a stop and starts a pause. The trail is measured as if the camera were looking straight along it, so the camera turning towards the pointer does not change the result, and as if it rode the same suspension, so the trail measured is the trail on screen. When the mouse leaves the window, or the window loses focus, the factor drops to 0 and you coast to a stop.

Holding the mouse button down, or holding Space, is a **brake**. It treats the track factor as 0, so you stop more quickly than coasting (at `brakeDeceleration`) and a pause begins after `movement.shortPause` as usual. The spark still follows the pointer while you brake, so you can stop and look around. Releasing the brake lets travel resume with the normal acceleration. On touch, one finger held on the screen means "keep travelling", and two fingers are the brake. Two fingers held still stop you, drawing them down backs you up, and drawing them up moves you forward, as described below. Once two fingers are down, the brake stays on until every finger has lifted, so lifting the last finger does not set you off again. A single touch that begins once travel has come to rest holds you still until the finger has moved further than `input.tapMaxDistance`, so a tap or a second finger landing does not nudge you on first. The finger then guides the spark as usual. A touch while you are still coasting to a stop, or gliding towards a discovery, steers straight away.

### Backing up

While braking, you can **back up** along the trail by drawing the pointer down from where the brake began, by pressing the down arrow while holding Space, or on touch by drawing two fingers down.

- **Touch.** Two fingers measure the drag of their midpoint from where it was when the second finger landed, so the spark's position on screen does not limit it. The drag is scaled by `input.touchSensitivity`, so a drag of about 100 pixels reaches full speed.
- **Speed.** Once you have stopped, the reverse begins after the pointer has moved `reverseDeadZone` down, and builds to its full speed of `reverseSpeed` times `maxSpeed` over a further `reverseRange`.
- **Stopping.** Moving the pointer back up slows the reverse to a stop. Releasing the brake also slows it to a stop, and travel then resumes forwards as usual.
- **Limit.** You can back up at most `reverseLimit` metres behind the furthest point you have reached, and the reverse eases to a stop over the last `reverseSlowDistance` metres. The forest and the trail surface behind you are kept for the furthest point reached, which is why `reverseLimit` cannot exceed 15 metres.
- **Pause and light.** Backing up counts as a pause, so a discovery that is showing stays. The light holds its reach while you back up, though, because a growing light would push the lit ground forwards while the scenery goes by. It carries on growing once you stop.
- **Camera.** The camera keeps facing forwards, so you back up without seeing where you are going.

### Moving forward under the brake

While braking, you can **move forward** along the trail by drawing the pointer up from where the brake began, by pressing the up arrow while holding Space, or on touch by drawing two fingers up. This works wherever the pointer is, so you can move on from a stop without first pointing back at the trail. Touch measures the drag as it does for backing up.

- **Speed.** It mirrors backing up. Travel begins after the pointer has moved `reverseDeadZone` up, and builds to its full speed of `dragForwardSpeed` times `maxSpeed` over a further `reverseRange`. Like pointing at the trail, the drag must reach `movement.moveFactor` of its full speed to set you moving, and you keep moving until it falls below `movement.stillFactor`.
- **Stopping.** Moving the pointer back to where the brake began brakes you to a stop. Releasing the brake lets you coast to a stop, unless the pointer is then over the trail ahead.
- **Pause and light.** Moving forward counts as travelling, so the light narrows as it does when you travel, and stopping afterwards begins a fresh pause that can reveal a discovery. The pointer only rests where the drag leaves it, so pointing at a discovery does not hold you still, but you still stop short of a discovery you are gliding towards.

### Gliding towards a discovery

Steering off the trail towards a discovery you can see (lit, or glinting close enough to investigate) does not stop you short of it. While the pointer is on the discovery, or between the trail and the discovery on screen, you keep **gliding** towards it even after the pause has begun, so the light grows as you approach.

- **Speed.** The glide runs at the same speed wherever the pointer is in that corridor or on the discovery. It travels at `approachSpeed` towards a far discovery and slows as it nears it. Close to the trail, ordinary travel takes over wherever it is faster.
- **Ending.** The glide carries on while the mouse is left still, because it ends by itself near the discovery. Over the last `approachSlowDistance` metres its speed is in proportion to the distance left, so it settles gently to a stop. It ends early if the discovery would otherwise drift beyond `approachViewEdge` on screen.
- **Camera.** While you point at the discovery the camera turns towards it, by up to `approachTurn` and `approachTilt`, so one near the edge of the screen comes back in and you can still glide towards it.
- **Standoff.** The spark flies between `spark.stillDistance` and `spark.distance` metres in front of you, coming back as you slow, so while you steer towards a discovery, all travel is limited so that you stop while the nearest edge of the discovery's body is still `approachStandoff` metres from the spark in a straight line, or before it would drift beyond `approachViewEdge`. The spark then ends in front of it rather than passing through it. This holds even if the pointer is close enough to the trail to keep you moving, and you slow harder than `approachDeceleration` if that is needed to stop in time. Steering begins as soon as the pointer is on a discovery or in the corridor beside it, so it can begin when you are already at or inside the stopping point. You then stop at once, in a single frame, because there is no room left to slow down in.
- **Leaving.** A revealed discovery is only set aside once you point back along the trail itself. Pointing into the forest away from any discovery stops you as usual, and the brake or the mouse leaving the window stops the glide too. While you point at a discovery, `movement.investigateFactor` holds travel to the glide, even where the pointer still overlaps the trail.

### Travel and camera settings

| Setting | Default | Range | Description |
|---|---|---|---|
| `travel.maxSpeed` | 6 | 0–20 | Travel speed along the trail, in metres per second, while the pointer is right over the trail. The speed is this multiplied by the track factor. |
| `travel.trackNear` | 6 | 0–30 | Metres ahead where the measured stretch of trail starts. The near end of the trail always sits near the bottom centre of the screen, so a small value lets a centred pointer travel through bends. Larger values make you follow bends with the pointer, or pause. |
| `travel.trackFar` | 14 | 1–60 | Metres ahead where the measured stretch of trail ends. May not be less than `trackNear`. |
| `travel.trackInner` | 0.12 | 0–1 | Screen distance from the trail within which the track factor is 1, for full speed. |
| `travel.trackOuter` | 0.45 | 0.01–2 | Screen distance from the trail beyond which the track factor is 0. Between `trackInner` and this it falls smoothly. May not be less than `trackInner`. |
| `travel.trackVerticalWeight` | 0.5 | 0–2 | How much vertical distance from the trail counts compared with horizontal distance. Below 1, pointing above or below the trail matters less than pointing to its side. |
| `travel.restDelay` | 3 | 0–30 | Seconds the pointer can stay perfectly still before you start to come to rest. A finger held on a touch screen, or a held arrow key, does not count as still. |
| `travel.restEase` | 1.5 | 0.1–10 | Seconds over which the track factor then fades to 0, so you coast to a stop and a pause begins. Any pointer movement resumes travel at once. |
| `travel.restSpeed` | 0.02 | 0–0.5 | Pointer speed (screen units per second) below which the pointer counts as perfectly still, which allows for sensor noise. |
| `travel.acceleration` | 2.5 | 0.1–20 | A spring rate, per second, not an acceleration in metres per second per second. How quickly travel builds up. |
| `travel.deceleration` | 1.6 | 0.1–20 | A spring rate, per second, like `acceleration`. How quickly you coast to a stop when you pause. |
| `travel.brakeDeceleration` | 6 | 0.1–40 | A spring rate, per second, like `acceleration`. How quickly the brake stops you while the mouse button or Space is held. With the default you stop from full speed in about a second. |
| `travel.reverseSpeed` | 0.5 | 0–1 | Fastest reverse while braking, as a fraction of `maxSpeed` (3 metres per second with the defaults, the same as `dragForwardSpeed`). 0 turns backing up off. |
| `travel.reverseDeadZone` | 0.08 | 0–0.5 | Screen distance the pointer must move down from where the brake began before you start to back up, so an unsteady hand on the brake does not creep backwards. |
| `travel.reverseRange` | 0.3 | 0.05–1 | Further screen distance over which the reverse builds from 0 to full speed. |
| `travel.reverseLimit` | 12 | 0–15 | Furthest you can back up, in metres behind the furthest point you have reached. Capped at 15, because the forest and trail surface kept behind you only cover that much. |
| `travel.reverseSlowDistance` | 3 | 0.5–10 | Metres over which the reverse eases to a stop before the limit. |
| `travel.dragForwardSpeed` | 0.5 | 0–1 | Fastest forward travel from drawing the pointer up while braking, as a fraction of `maxSpeed` (3 metres per second with the defaults). It shares the reverse's dead zone and range. 0 turns it off, so a drag up only brakes. |
| `travel.airCarry` | 0.5 | 0–1 | The slowest you travel while in the air over a jump, as a share of `maxSpeed`. In the air you keep at least this speed and the brake waits until touchdown, so you always land. Backing up stops at the touchdown of the last jump rather than reversing back through the air. |
| `travel.approachSpeed` | 0.7 | 0–1 | Top speed of the glide towards a discovery, as a fraction of `maxSpeed`, with the pointer on the discovery or between it and the trail. At the default that is 4.2 m/s. The glide keeps this speed until it is `approachSlowDistance` from its end, then slows. 0 turns the glide off. |
| `travel.approachWidth` | 0.2 | 0–1 | Half-width, in screen units, of the corridor between the trail and a discovery in which the pointer keeps the glide going. |
| `travel.approachStandoff` | 5 | 0–20 | Metres between the spark and the nearest edge of the discovery's body, in a straight line, when you stop for it. The edge is the species' `footprint` times its scale from the point half its scale above its anchor (`bodyCentre`), so a kangaroo keeps the spark as far off as a sugar glider. Stopping well clear keeps its light from washing the discovery out, and keeps the spark from passing through it. The spark comes to rest `spark.stillDistance` metres in front of you, so you stop with the discovery this much further away. |
| `travel.approachSlowDistance` | 4 | 0.1–20 | Metres over which the glide slows before it ends. Within this distance its speed is in proportion to the distance left, so at half the distance it is at half speed, and it settles gently to a stop. A larger value starts slowing sooner and makes the end of the glide longer. |
| `travel.approachDeceleration` | 2.5 | 0.1–20 | A true deceleration in metres per second per second, unlike the three spring rates above. While you steer towards a discovery, travel slows at this rate to stop with the spark in front of it. From full speed this takes about 7 metres. If there is less room than that, you slow harder so you still stop in time. If you are already at or inside the stopping point when you begin steering towards a discovery, you stop at once. |
| `travel.approachViewEdge` | 0.9 | 0.1–1 | How far from the centre of the screen (1 is the edge) a discovery may drift before the glide ends. Travel along the trail also stops before it drifts past this. Discoveries beside the trail drift outwards as you approach, so this often ends the glide before you reach the standoff. It is measured on the screen you see, so turning towards a discovery you point at (`approachTurn` and `approachTilt`) leaves room to glide on, and so does the camera turning towards the pointer, which on a narrow screen can be a large turn (`lookAround`). |
| `travel.approachTurn` | 30 | 0–60 | While you point at a discovery, the camera turns sideways towards it by up to this many degrees, so one near the side of the screen comes back in and the glide can carry you towards it. Without it, a discovery already near `approachViewEdge` would hold you still. It turns back once you point elsewhere. On a narrow screen it also turns towards a discovery revealed off the side of the screen (see `discoveries.placementAspect`). Set to 0 to keep looking along the trail. |
| `travel.approachTilt` | 15 | 0–45 | The same for looking up or down, in degrees, for an animal high in a tree near the top of the screen. |
| `travel.approachTurnTo` | 0.5 | 0–1 | How far in from the edge the camera turns a discovery you point at, from the centre (0) to the edge (1). It only turns as far as this needs, so a discovery already nearer the centre does not move the camera. |
| `travel.approachTurnRate` | 1.5 | 0.1–10 | How quickly the camera turns towards a discovery you point at, and back again. |
| `travel.steerStrength` | 0.35 | 0–5 | Metres the camera drifts sideways on the trail when the spark is at the side of the screen. |
| `travel.steerRate` | 1.5 | 0.1–10 | How quickly that sideways drift follows the spark. |
| `travel.yawFollow` | 0.25 | 0–1 | How much the camera turns to look towards the spark's side of the screen. |
| `travel.lookAround` | 1 | 0–1 | On a screen narrower than `lookAroundAspect`, such as a phone held upright, how much of the missing side view the camera turns to show when the spark is held at a side edge. At 1, the edge of the screen looks as far round as a screen of the reference shape would. |
| `travel.lookAroundAspect` | 1.6 | 0.5–3 | The width-to-height ratio whose side view a narrower screen can turn to see. Wider screens do not turn. |
| `travel.lookAroundStart` | 0.35 | 0–0.95 | How far from the centre towards the side edge (0 to 1) the spark must be before the view starts to turn, so steering along the trail stays steady. |
| `travel.lookAroundRate` | 3 | 0.1–20 | How quickly the view turns to follow. |
| `travel.cameraHeight` | 1.15 | 0.2–5 | Eye height above the ground, in metres. |
| `travel.suspensionRate` | 18 | 4–60 | Stiffness of the camera's suspension. The camera and the point it looks at follow the ground through a critically damped spring at this rate, so a sudden step, such as the edge of a boardwalk, is absorbed in about 0.2 s instead of jolting the view. Lower is softer and lags further behind on slopes, by about 2 ÷ rate seconds of climb. |
| `travel.lookAhead` | 6.5 | 1–40 | Metres along the trail that the camera looks towards. |
| `travel.lookDown` | 0.35 | −2 to 2 | Metres below eye height at the look-ahead point; positive tilts the view slightly down. |
| `travel.swayAmplitude` | 0.025 | 0–0.3 | Metres of gentle up-and-down bob while travelling. |
| `travel.swayFrequency` | 0.55 | 0–3 | Bobs per metre travelled. |
| `travel.parallax` | 0.35 | 0–2 | Metres the camera shifts with the pointer, which gives a sense of depth even when standing still. |
| `travel.fov` | 55 | 20–100 | Vertical field of view in degrees. |

## Terrain and trail shape

| Setting | Default | Range | Description |
|---|---|---|---|
| `terrain.amplitude` ↻ | 0.9 | 0–5 | Height in metres of the gentle rises and dips in the ground. |
| `terrain.scale` ↻ | 0.05 | 0.001–0.5 | How often the ground rises and falls; higher is bumpier. |
| `terrain.octaves` ↻ | 3 | 1–6 | Layers of detail in the ground shape. |
| `terrain.windingAmount` ↻ | 1.15 | 0–1.6 | Maximum angle (radians) the trail swings to either side. 0 is a straight trail. Past the maximum the trail comes back near itself from further along than the ground and the plants look for it. |
| `terrain.windingFrequency` ↻ | 0.035 | 0.001–0.2 | How often the trail bends; higher is twistier. |
| `terrain.gridSize` ⟳ | 90 | 10–400 | Metres across the ground patch that follows the camera. |
| `terrain.gridResolution` ⟳ | 120 | 8–512 | Ground vertices per side. Higher gives smoother hills and sharper contour lines. |
| `terrain.recentreDistance` | 6 | 0.5–50 | Metres the camera moves before the ground patch is re-centred under it. |
| `terrain.recentreFrames` | 8 | 1–30 | Frames a re-centre is spread over. The new patch is sampled a few rows per frame and swapped in once complete, so lower values swap sooner but cost more per frame. |
| `terrain.trailRowSpacing` ⟳ | 0.35 | 0.1–2 | Metres between rows of the trail surface mesh. Smaller gives smoother berms and rollers at a small cost. Only the ground mesh rebuilds, not the chunks. |
| `terrain.trailColumns` ⟳ | 20 | 4–64 | Vertices across the trail surface mesh. Only the ground mesh rebuilds, not the chunks. |
| `terrain.groundSink` | 0.1 | 0–0.5 | Metres the ground patch is lowered under the trail surface so it never shows through, only along the stretch the trail surface covers. A change is sampled again over a few frames, like a re-centre. |

## Singletrack

The trail is shaped like a mountain bike singletrack: a narrow packed tread cut into the hillside, banked on the turns, with rollers, drainage dips and the occasional gully crossed by a timber boardwalk. Near you the trail is drawn by its own finely spaced surface, because the ground patch is too coarse to show a tread under a metre wide. Across the trail and its shoulders the slope of the hillside is levelled towards the height at the centreline, as a trail benched into a slope is. Dips and boardwalks are placed by chance in fixed stretches of trail, so the same seed always gives the same trail.

Graded sections also have **jump lines**: a few jumps in a row, each a takeoff that steepens to a lip, then either a flat-topped table or a dug gap, then a landing that rolls away. Easy (green) sections have none, intermediate (blue) sections have table tops, and difficult (black) sections have bigger table tops and gaps. Berms, rollers, dips, roots and rocks are kept off a jump line and its approaches. Over a jump the camera flies a falling arc, as under gravity, from the lip to the touchdown point. It then absorbs the landing like a rider's legs: it carries on down at the angle it arrived at and eases back up to the trail, so it lands without a jolt. The spark stays where you guide it in the view rather than flying its own arc ahead of you. It keeps above the ground as usual, and treats a gap as if it were bridged from the lip to the landing, so it skims across rather than dropping in. Its beam and its light reach the real ground, so they light the ramps and the gap floor as you pass.

| Setting | Default | Range | Description |
|---|---|---|---|
| `singletrack.width` ↻ | 0.8 | 0.3–3 | Width in metres of the packed tread. |
| `singletrack.edgeSoftness` ↻ | 0.2 | 0.01–1 | Metres over which the tread fades into the ground beside it. |
| `singletrack.shoulder` ↻ | 0.7 | 0.1–3 | Metres beyond the tread edge over which the trail's shaping blends back into the natural ground. |
| `singletrack.depth` ↻ | 0.035 | 0–0.4 | How far in metres the tread is worn below its edges. |
| `singletrack.lipHeight` ↻ | 0.02 | 0–0.2 | Height in metres of the small ridge of spoil along each edge of the tread. |
| `singletrack.bench` ↻ | 0.75 | 0–1 | How much the hillside's cross-slope is levelled across the trail. 0 follows the natural ground; 1 makes the trail flat from side to side. |
| `singletrack.bermGain` ↻ | 3 | 0–20 | Bank angle per unit of curvature. Higher banks gentler turns more steeply. 0 removes berms. |
| `singletrack.maxBank` ↻ | 0.3 | 0–0.8 | Steepest bank in radians (0.3 is about 17 degrees). |
| `singletrack.bermWidth` ↻ | 0.7 | 0.1–3 | Metres beyond the tread edge that a berm's raised outside wall reaches. |
| `singletrack.rollerAmplitude` ↻ | 0.12 | 0–0.5 | Height in metres of the rollers, the gentle bumps that come in sets along the trail. 0 removes them. |
| `singletrack.rollerWavelength` ↻ | 8 | 2–40 | Metres from one roller to the next. |
| `singletrack.dipSpacing` ↻ | 40 | 10–200 | Length in metres of each stretch of trail that may hold one drainage dip. |
| `singletrack.dipChance` ↻ | 0.35 | 0–1 | Chance that a stretch has a drainage dip. |
| `singletrack.dipDepth` ↻ | 0.22 | 0–1 | Depth in metres of a drainage dip, which has a mound of spoil on its far side. |
| `singletrack.dipLength` ↻ | 2.5 | 0.5–10 | Length in metres of a drainage dip along the trail. |
| `singletrack.bridgeSpacing` ↻ | 140 | 30–1000 | Length in metres of each stretch of trail that may hold one boardwalk. The first stretch never has one. |
| `singletrack.bridgeChance` ↻ | 0.5 | 0–1 | Chance that a stretch has a boardwalk over a gully. |
| `singletrack.bridgeLength` ↻ | 10 | 3–30 | Length in metres of a boardwalk. |
| `singletrack.gullyDepth` ↻ | 1.3 | 0–4 | Depth in metres of the gully under a boardwalk. |
| `singletrack.gullyReach` ↻ | 10 | 2–40 | How far in metres the gully runs either side of the trail before it fades into the hillside. |
| `singletrack.deckLift` ↻ | 0.2 | 0–1 | Height in metres of a boardwalk deck above the trail at its ends. |
| `singletrack.deckRamp` ↻ | 1.2 | 0–5 | Metres over which the camera and the spark ride up onto a boardwalk's lift at each end, instead of stepping up in one frame. The planks and anything standing on them keep the full lift. |
| `singletrack.deckWidth` ↻ | 1.1 | 0.5–3 | Width in metres of a boardwalk deck. The planks are laid across it on two stringers, carried by pairs of posts down to the gully floor. |
| `singletrack.jumpSpacing` ↻ | 120 | 30–1000 | Length in metres of each stretch of trail that may hold one jump line. The first stretch never has one, and a stretch that crosses a change of grade or comes near a boardwalk has none. |
| `singletrack.jumpChance` ↻ | 0.6 | 0–1 | Chance that a stretch on an intermediate or difficult section has a jump line. Reduced motion sets it to 0. |
| `singletrack.gapShare` ↻ | 0.5 | 0–1 | Share of the jumps on difficult sections that are gaps rather than table tops. |
| `singletrack.jumpLineMax` ↻ | 3 | 1–6 | Most jumps in one line. Each line has between one and this many, as many as fit the stretch. |
| `singletrack.jumpLineGap` ↻ | 5 | 1–30 | Metres of trail between the end of one landing and the next takeoff in a line. |
| `singletrack.jumpHeight` ↻ | 0.7 | 0.1–2 | Height in metres of the lip and deck of a jump on an intermediate section. |
| `singletrack.difficultJumpScale` ↻ | 1.4 | 1–2.5 | How much bigger jumps are on difficult sections. It scales their height and every length. |
| `singletrack.takeoffLength` ↻ | 3 | 1–10 | Length in metres of a takeoff, from where it leaves the trail to the lip. Shorter makes a steeper lip. |
| `singletrack.tableLength` ↻ | 3 | 0.5–10 | Length in metres of a table top's flat deck. |
| `singletrack.gapLength` ↻ | 2.5 | 1–8 | Length in metres of the gap between a lip and its landing. |
| `singletrack.gapDepth` ↻ | 0.3 | 0–1 | Depth in metres that the floor of a gap is dug below the trail. |
| `singletrack.landingLength` ↻ | 4.5 | 1–12 | Length in metres of a landing, from the knuckle down to the trail. |
| `singletrack.touchdown` ↻ | 0.5 | 0–1 | Where the camera's arc comes down, as a share of the way down the landing. 0.5 is the landing's steepest point. |
| `singletrack.landingAbsorb` ↻ | 2 | 0–5 | Metres after touchdown over which the camera absorbs the landing. It carries on down at the slope it arrived at, then eases back up to the trail, so it lands without a jolt. The dip is deeper the harder the landing. 0 lands with a jolt. |
| `singletrack.cameraRoll` | 0.5 | 0–1.5 | How much the view leans into a banked turn, as a share of the bank angle. 0 keeps the horizon level. Reduced motion sets it to 0. |
| `singletrack.edgeWander` | 0.06 | 0–0.3 | Metres the edge of the tread wanders in and out, so it is never a straight line. |
| `singletrack.lineWander` | 0.12 | 0–0.4 | Metres the worn riding line wanders either side of the centre. |
| `singletrack.lineWidth` | 0.06 | 0.01–0.3 | Width in metres of the worn riding line. A fainter second line runs beside it. |
| `singletrack.lineDarkness` | 0.3 | 0–1 | How much darker the riding lines are than the rest of the tread. |
| `singletrack.packedDarkness` | 0.2 | 0–1 | How much darker the packed centre of the tread is than its margins. |
| `singletrack.edgeLitter` | 0.6 | 0–1 | How much leaf litter drifts onto the tread from its edges. 0 keeps the tread bare. |
| `singletrack.rootsPerChunk` ⟳ | 4 | 0–30 | Tree roots crossing the tread in each chunk. None are placed on or near a boardwalk. |
| `singletrack.rootLengthMin` / `rootLengthMax` ⟳ | 0.7 / 1.6 | 0.2–5 | Length range of a root in metres. |
| `singletrack.rootRadiusMin` / `rootRadiusMax` ⟳ | 0.025 / 0.07 | 0.005–0.3 | Radius range of a root at its thick end, in metres. |
| `singletrack.treadRocksPerChunk` ⟳ | 5 | 0–40 | Flat rocks worn into the tread in each chunk. |
| `singletrack.treadRockSizeMin` / `treadRockSizeMax` ⟳ | 0.06 / 0.2 | 0.02–0.5 | Radius range of a tread rock in metres. Small ones are more common. |
| `singletrack.rockGardenChance` ⟳ | 0.25 | 0–1 | Chance that a chunk has a rock garden, a short stretch where the trail crosses a jumble of rocks. |
| `singletrack.rockGardenRocks` ⟳ | 16 | 0–60 | Rocks in a rock garden. They are a little larger and less buried than tread rocks. |
| `singletrack.rockGardenLength` ⟳ | 5 | 1–20 | Length of a rock garden in metres. |
| `singletrack.markerChance` ⟳ | 0.5 | 0–1 | Chance that a chunk has a trail marker: a timber post beside the tread with a plate facing you as you approach. The plate shows the trail's difficulty grade and an arrow for the way ahead, which leans or points sideways before a turn. |
| `singletrack.markerHeight` ⟳ | 1 | 0.4–2 | Height of a marker post above the ground, in metres. |
| `singletrack.markerOffset` ⟳ | 0.35 | 0–2 | Metres between the edge of the tread and a marker post. |
| `singletrack.markerRoughness` | 0.9 | 0–1 | How rough the marker's plate, symbol and arrow are. Lower values give a sharper, brighter highlight in the beam, like polished metal, and 1 gives a flat, painted look. |
| `singletrack.markerPostTorchShare` | 0.3 | 0–1 | The fraction of the torch's light that a marker's timber post receives, like `trees.torchShare`. The post stands square to the beam, so it glares at the full torch. The plate, symbol and arrow take `singletrack.markerTorchShare`. |
| `singletrack.markerTorchShare` | 0.1 | 0–1 | The fraction of the torch's light that a marker's plate, symbol and arrow receive, like `singletrack.markerPostTorchShare`. The plate faces you square-on, so at the full torch it burns out to white. Its plate is pale, so it needs a smaller share than the post to look as bright. Each face is lit from whichever side the spark is on, so a marker the spark has just passed does not turn black. |
| `singletrack.markerSectionLength` ↻ | 300 | 50–5000 | Length in metres of each section of trail that carries one difficulty grade: easy (green circle), intermediate (blue square) or difficult (black diamond). |

## Forest

The forest is generated in chunks along the trail as you travel.

| Setting | Default | Range | Description |
|---|---|---|---|
| `chunks.length` ⟳ | 24 | 8–100 | Metres of trail per chunk. |
| `chunks.ahead` ⟳ | 3 | 1–8 | Chunks kept generated ahead of you. |
| `chunks.behind` ⟳ | 1 | 0–4 | Chunks kept behind you. |
| `trees.perChunk` ⟳ | 22 | 0–80 | Trees per chunk. |
| `trees.minSpacing` ⟳ | 2.6 | 0.5–10 | Minimum metres between trunks. |
| `trees.trailClearance` ⟳ | 2.3 | 0.5–10 | Trees stay at least this many metres from the trail. |
| `trees.maxLateral` ⟳ | 30 | 5–80 | Trees are placed up to this many metres either side of the trail. A chunk's trees keep clear of the trees of the chunks within twice this distance behind it, and its rocks of the trees within that distance on either side, so a larger value, or a shorter `chunks.length`, makes building a chunk slower. `rocks.maxLateral` sets the distance instead when it is larger. |
| `trees.heightMin` / `heightMax` ⟳ | 10 / 24 | 2–40 / 2–60 | Tree height range in metres. |
| `trees.radiusMin` / `radiusMax` ⟳ | 0.12 / 0.42 | 0.03–1.5 / 0.03–2 | Trunk radius range in metres, above the flare at the base, which can add up to 70%. `trees.girthMin` and `girthMax` override the radius for about a quarter of trees at the defaults. |
| `trees.girthMin` / `girthMax` ⟳ | 0.6 / 1.8 | 0.1–3 / 0.1–5 | How much thicker or thinner than its form's usual proportions a tree may be drawn, as a multiple of them. The trunk and branches thicken together. A tree whose radius would fall outside these limits is drawn at the nearest limit instead. At the defaults about a fifth of trees, mostly tall ones given a small radius, are thickened to the minimum, and about one in fifteen is thinned to the maximum. |
| `trees.leanMax` ⟳ | 0.12 | 0–0.5 | Maximum lean of a trunk, in radians. |
| `trees.canopyClusters` ⟳ | 9 | 0–12 | Gum-leaf sprays per tree. The crown gets the first, then the branch tips from the highest down, then further back along the longest branches. A spray on a low branch is made smaller, so it hangs no lower than 1.6 m above the ground. |
| `trees.canopySizeMin` / `canopySizeMax` ⟳ | 1.6 / 3.6 | 0.5–8 / 0.5–12 | Size range of each spray, in metres. |
| `trees.barkPatchScale` | 2.2 | 0.1–20 | Size of the peeling-bark patches in the procedural bark shown before the photographic textures load. |
| `trees.swayStrength` | 0.22 | 0–2 | Metres the crown of each tree sways in the wind. The leaf clusters move with the branches they hang from. |
| `trees.leafFlutter` | 0.6 | 0–2 | How far the leaf clusters flutter about the point where they hang, as a share of `grass.windStrength`. |
| `trees.leafFlutterSpeed` | 0.7 | 0–2 | How quickly the leaf clusters flutter, as a share of `grass.windSpeed`. |
| `trees.torchShare` | 0.25 | 0–1 | The fraction of the torch's light that tree trunks, their leaves, the dead stubs on them, and the bark and sawn tops of stumps receive, like each species' `torchShare` for discoveries. Lower it if pale trunks glare in the beam. Mushrooms take `mushrooms.torchShare` and ghost fungi take `ambient.fungusTorchShare`. Marker posts take `singletrack.markerPostTorchShare` and their plates take `singletrack.markerTorchShare`. The ground, grass, roots and boardwalk timber take the full torch, because they are small or meet the light at a slant, so they do not glare. |
| `rocks.perChunk` ⟳ | 16 | 0–80 | Rocks per chunk. |
| `rocks.trailClearance` ⟳ | 0.9 | 0–10 | Metres between the trail's centreline and the nearest edge of a rock, so large rocks sit further back. |
| `rocks.maxLateral` ⟳ | 18 | 2–60 | Rocks are placed up to this many metres either side of the trail. |
| `rocks.sizeMin` / `sizeMax` ⟳ | 0.15 / 1.1 | 0.05–3 / 0.05–5 | Rock size range in metres. Small rocks are far more common than large ones. |
| `rocks.torchShare` | 0.5 | 0–1 | The fraction of the torch's light that rocks receive, like `trees.torchShare`. |
| `stumps.perChunk` ⟳ | 2 | 0–20 | Old eucalypt stumps per chunk, with flared feet and sawn, weathered tops. Their bark takes `trees.torchShare`. |
| `stumps.trailClearance` ⟳ | 1.2 | 0–10 | Metres between the trail's centreline and the nearest edge of a stump's foot. |
| `stumps.maxLateral` ⟳ | 12 | 2–60 | Stumps are placed up to this many metres either side of the trail. |
| `stumps.radiusMin` / `radiusMax` ⟳ | 0.15 / 0.4 | 0.1–1.5 | Stump radius range at the cut, in metres. The foot flares to a third wider. |
| `stumps.heightMin` / `heightMax` ⟳ | 0.35 / 1.1 | 0.1–3 | Stump height range in metres. |
| `stumps.fungusShare` ⟳ | 0.5 | 0–1 | Share of stumps with a ghost fungus cluster, which may start part way up the side. The cluster uses the `ambient.fungus*` settings. |
| `grass.perChunk` ⟳ | 170 | 0–600 | Grass tussocks per chunk. |
| `grass.trailClearance` ⟳ | 0.75 | 0–5 | Tussocks stay at least this many metres from the trail. |
| `grass.maxLateral` ⟳ | 12 | 1–40 | Tussocks are placed up to this many metres either side of the trail. |
| `grass.heightMin` / `heightMax` ⟳ | 0.25 / 0.75 | 0.05–2 / 0.05–3 | Tussock height range in metres. |
| `grass.edgeBias` ⟳ | 0.6 | 0–1 | How strongly grass gathers along the trail's edges. 0 spreads it evenly. |
| `grass.windStrength` | 0.08 | 0–0.5 | Metres the grass tips move in the wind. Scaled by `trees.leafFlutter`, it also sets how far the leaves flutter about the point where they hang from their branch. |
| `grass.windSpeed` | 1.1 | 0–5 | Speed of the wind gusts. |
| `mushrooms.groupShare` ⟳ | 0.6 | 0–1 | Share of trees with a group of vermilion grisettes in the leaf litter around them. |
| `mushrooms.perGroupMin` / `perGroupMax` ⟳ | 2 / 12 | 0–20 | Range of mushrooms in each group, chosen afresh for each one. |
| `mushrooms.groupRadius` ⟳ | 0.35 | 0–1.5 | Radius of a group in metres. |
| `mushrooms.reachMin` / `reachMax` ⟳ | 0.4 / 2.2 | 0–6 / 0–8 | How far a group sits from its tree's trunk, in metres. |
| `mushrooms.trailClearance` ⟳ | 0.9 | 0–5 | Mushrooms stay at least this many metres from the trail. |
| `mushrooms.heightMin` / `heightMax` ⟳ | 0.08 / 0.12 | 0.02–0.4 | Mushroom height range in metres, about one and a half times life size so they read at a distance. |
| `mushrooms.brightness` | 1 | 0–3 | Brightness of the mushrooms' texture. Below 1 darkens them and above 1 brightens them. They do not glow, so the torch is still their only light. |
| `mushrooms.torchShare` | 0.3 | 0–1 | The fraction of the torch's light that the mushrooms receive, like `trees.torchShare`. Far down the beam the ground takes the light at a glancing angle while the upright mushrooms take it square on, so at full strength they glow against dark ground. |

### Native plants

The plants are fitted in around everything else in the forest, so changing these settings never moves a tree, a rock or a spot where a discovery can be. No plant may touch such a spot. A discovery is never placed where a plant would hide it from anywhere the visitor could stop or glide to, so the plants affect which spot is chosen. Every quality level has the same plants and draws some or all of them, so a change of level never moves a plant.

| Setting | Default | Range | Description |
|---|---|---|---|
| `plants.trailClearance` ⟳ | 1 | 0–5 | Metres kept between the trail's centreline and any part of a plant, with room for its sway. |
| `plants.sparkClearance` ⟳ | 2.7 | 0–5 | Metres kept between the trail's centreline and any part of a plant that reaches higher above the ground than `spark.minHeight`, so that the spark does not fly through it. Kangaroo grass, mat-rush and flax lily are exempt: like the grass tussocks, they keep only `plants.trailClearance`, and the spark may brush through their tips. |
| `plants.grassChecked` ⟳ | 170 | 0–400 | How many of each chunk's grass tufts the low plants must not be hidden behind, counted from the first. It matches `grass.perChunk` at high quality and does not change with the quality level, so plants stay in the same places. A tuft that a lower level does not draw still counts. |
| `plants.hidingHeight` ⟳ | 0.75 | 0–2 | A low plant is not placed where a tuft of grass hides it from the nearest part of the trail. A tuft can hide it only if the tuft is at least this share of the plant's height. The low plants are `lomandra`, `flaxLily`, `kangarooGrass` and `everlasting`. |
| `plants.hidingReach` ⟳ | 0.8 | 0–3 | How many metres in front of a low plant, towards the trail, a tuft of grass can stand and still hide it. |
| `plants.tuftMiddle` ⟳ | 0.25 | 0–1 | How wide the thick middle of a tuft of grass is to each side, as a share of the tuft's height. A tuft hides a low plant only if this middle, widened by the plant's base, is in the way. |
| `plants.countSpread` ⟳ | 0.7 | 0–1 | How far each chunk's count of a plant varies either way about its `perChunk`, as a share of it. At 0.7 a chunk has from 30% to 170% of `perChunk`. Raising it also raises the most pieces that a chunk can draw. |
| `plants.rockChance` ⟳ | 0.5 | 0–1 | The chance that a group of a plant that favours rocks, which is only `lomandra`, is placed beside a rock, when the chunk has one at a distance from the trail that the plant allows. Otherwise the group is placed in the best of a few clear places, as for any other plant. |
| `plants.mushroomCover` ⟳ | 0.6 | 0–1 | A plant is not drawn if a mushroom stands within this share of the radius of any part of it, because it would hide the mushroom. A mushroom nearer the edge of a part shows through. The plant still keeps its place. |
| `plants.torchShare` | 0.25 | 0–1 | The fraction of the torch's light that the plants receive, like `trees.torchShare`. Lower it if leaves glare in the beam. |
| `plants.flowerBrightness` | 1 | 0–1 | Brightness of the wattle, tea-tree and everlasting flowers and other pale parts. Lower it if flowers glow in the beam. It does not change leaves. |
| `plants.fadeStart` / `fadeEnd` | 26 / 34 | 5–100 / 6–120 | Metres from the camera over which plants thin out and disappear. The fog hides most of them by then. |

Each plant also has its own settings under `plants.<name>`, all marked ⟳:

- **`perChunk`** is how many plants a 24 m chunk has on average, from 0 to 60, if there is room for them all. Each chunk's count varies either way by up to `plants.countSpread` of it, which is 70%. A number below 1 leaves many chunks with none.
- **`shown`** is the share of those plants that are drawn, from 0 to 1. It is 1 at high quality. The ones that are not drawn still keep their places, and a discovery is not placed behind them either.
- **`heightMin`** and **`heightMax`** (metres) are the range of heights. For the coral pea, they are the range of its stem's length.
- **`distanceMin`** and **`distanceMax`** (metres) are how close to the trail and how far from it the plant's base can be. The two settings above still apply. Each `distanceMin` is the closest that the smallest plant of its kind could stand without breaking them, so lowering it further adds no plants nearer the trail. For the coral pea it is the distance to the near edge of the rock or stump it climbs.
- **`edgeBias`**, from 0 to 1, is how strongly the middles of the plant's groups gather towards `distanceMin`, as `grass.edgeBias` does for the grass. 0 spreads them evenly between the two distances. It is 0.6 for kangaroo grass, mat-rush and flax lily, so they gather by the trail like the grass, and 0 for the rest. The coral pea ignores it, because it goes where there is something to climb.
- **`groupMin`** and **`groupMax`** are how many plants grow together in a group. The coral pea always grows alone, so it ignores these and `groupRadius`.
- **`groupRadius`** (metres) is how far from the middle of its group a plant can be.
- **`wind`** is how far the plant flutters in the wind, as a share of the grass, from 0 to 1.
- **`flowerShare`** is the share of silver wattles and tea-trees that are in flower. It is 0.33 for both.
- **`frondsMin`** and **`frondsMax`** are how many fronds each bracken has. They are 5 and 7.
- **`frondsShown`** is the most of a bracken's fronds that are drawn. It is 7, and 4 on low quality.

| Plant | `perChunk` | `heightMin`–`heightMax` | `distanceMin`–`distanceMax` | `groupMin`–`groupMax` | `groupRadius` | `wind` |
|---|---|---|---|---|---|---|
| `bracken` | 14 | 0.6–1.2 | 3–14 | 4–9 | 2 | 0.4 |
| `kangarooGrass` | 18 | 0.6–1 | 1.3–14 | 4–8 | 2.2 | 1 |
| `lomandra` | 8 | 0.5–0.8 | 1.3–14 | 1–3 | 1.2 | 0.6 |
| `everlasting` | 8 | 0.15–0.3 | 1.1–10 | 3–6 | 0.9 | 0.4 |
| `flaxLily` | 5 | 0.5–0.8 | 1.3–14 | 2–4 | 1.2 | 0.6 |
| `teaTree` | 3 | 1–2 | 3.2–14 | 2–4 | 2 | 0.3 |
| `silverWattle` | 2 | 2–4 | 3.4–14 | 2–4 | 3 | 0.4 |
| `coralPea` | 2 | 0.9–2 | 1–14 | 1–1 | 0 | 0.2 |
| `sheOak` | 0.5 | 4–6 | 3.5–16 | 1–3 | 4 | 0.6 |

### Scribbly gums

Some of the trees that are not rough all the way up are scribbly gums, *Eucalyptus rossii*. They have pale, smooth bark from the ground up, and so do their branches and dead stubs. Most also have scribbles on their trunks: the tunnels of moth larvae, drawn in code. Both need the photographic textures.

Each trunk is divided into rows up its height, and each row into cells around it. A cell is either bare or holds one patch of tracks, and the tree's seed decides which, so a tree looks the same on every visit to its forest. The forest's seed makes eight different patches, with one to five tracks in each. A thin trunk has fewer cells, and one too thin for a whole patch has none.

The widths below are for life-size tracks, in millimetres, and `scale` enlarges the whole marking. They are estimates from two photos in a research paper (see [Plant images](ASSETS.md#plant-images)). At life size, the tracks would be too thin to see from the trail.

| Setting | Default | Range | Description |
|---|---|---|---|
| `scribbles.share` | 0.25 | 0–1 | Share of the trees that are not rough all the way up that are scribbly gums. At the default, they are a quarter of the 70% of trees that are not rough all the way up, so 17.5% of all trees. A count over 60 forests found 17%. Each tree's seed decides which. |
| `scribbles.barkColour` | `#675f50` | | The cream of scribbly gum bark. It is set much darker than it looks by torchlight, because upright pale trunks glare in the beam. Make it darker still if they glare. The torch is very orange, so a more yellow or orange colour here soon looks orange. |
| `scribbles.freshBarkColour` | `#5e523f` | | The tan that mottles the cream. |
| `scribbles.oldBarkColour` | `#3a3f45` | | The grey of the patches of old bark that have not come away yet. They are on trunks only, because on a branch they would be stripes across it. It is slightly blue, so that it still looks grey in the orange light. |
| `scribbles.oldBarkAmount` | 0.33 | 0–1 | How much of each trunk is old bark, from none at 0 to all of it at 1. It is not an exact share. |
| `scribbles.patchWidth` | 0.16 | 0.05–2 | Scale of the bark's patches of colour around the trunk, in metres. Larger values make wider patches. |
| `scribbles.patchHeight` | 0.6 | 0.05–5 | Scale of the bark's patches of colour up the trunk, in metres. Larger values make taller patches. |
| `scribbles.photoShare` | 0.5 | 0–1 | How much of the bark photo's light and dark shows on scribbly gums. 0 is plain, and 1 brings back its cracks and dark patches. |
| `scribbles.bumpShare` | 0.35 | 0–1 | How much of the bark photo's bumps show on scribbly gums, as a share of `textures.normalStrength`. |
| `scribbles.markedShare` | 0.85 | 0–1 | Share of scribbly gums that have scribbles. |
| `scribbles.coverMin` / `coverMax` | 0.35 / 1 | 0–1 | Range for how many of a marked trunk's cells have scribbles. Each tree has its own value, so some are sparse and others crowded. |
| `scribbles.scale` | 3 | 1–5 | How many times larger than life the scribbles are. Larger ones are easier to see, but fewer fit on each trunk. Changing it also moves them. |
| `scribbles.sizeMin` | 0.8 | 0.5–1 | Size of the smallest patches, as a share of the largest. |
| `scribbles.earlyWidth` ↻ | 0.6 | 0.3–1.5 | Width of a larva's early track in millimetres. It is a little thinner in its first half and a little wider in its second. |
| `scribbles.doubledWidth` ↻ | 2 | 1–3 | Width in millimetres of the regular zigzag once the larva has come back along it. It is half as wide where the larva passes only once. |
| `scribbles.heightMin` / `heightMax` | 0.4 / 6 | 0–5 / 0–10 | The lowest and highest that scribbles can be on a trunk, in metres. Only whole rows are used, so they can stop short of the top. |
| `scribbles.earlyColour` | `#1e0f07` | | Colour of the thin parts of a track, and the edges of the doubled part. |
| `scribbles.doubledColour` | `#0a0503` | | Colour of the middle of the doubled part. |
| `scribbles.strengthMin` / `strengthMax` | 0.75 / 1 | 0–1 | Range for how strongly each patch shows. Fainter ones look older. |
| `scribbles.fadeStart` / `fadeEnd` | 9 / 15 | 0–60 | Distances in metres from the camera over which scribbles fade out. They are thinner than a pixel well before they have gone. |

## Sky and backdrop

| Setting | Default | Range | Description |
|---|---|---|---|
| `backdrop.starCount` ⟳ | 1600 | 0–10000 | Number of stars. |
| `backdrop.starSize` | 1.2 | 0.1–5 | Star size. |
| `backdrop.starBrightness` | 1.2 | 0–5 | Star brightness. |
| `backdrop.starTwinkleSpeed` | 1.3 | 0–10 | How quickly the stars twinkle, in radians per second of each star's slow brightness wave. 0 stops the twinkle. |
| `backdrop.moonEnabled` | true | true/false | Show the moon and its glow. |
| `backdrop.moonAzimuth` | 32 | −180 to 180 | Moon direction in degrees: 0 is straight ahead at the start of the trail, positive is to the right. Moonlight comes from the same direction. |
| `backdrop.moonElevation` | 17 | 0–90 | Moon height above the horizon in degrees. Around 25 or more puts it above the top of the view. |
| `backdrop.moonSize` | 6 | 1–40 | Moon size. |
| `backdrop.moonBrightness` | 2 | 0–10 | Brightness of the moon and the glow around it. |
| `backdrop.ridgeLayers` ⟳ | 3 | 0–4 | Layers of distant ridges. The farthest layer is the sandstone escarpment. |
| `backdrop.ridgeHeight` ⟳ | 22 | 0–80 | Height of the rolling ridges. |
| `backdrop.escarpmentHeight` ⟳ | 46 | 0–120 | Height of the flat-topped escarpment. 0 removes it. |
| `backdrop.haze` | 0.55 | 0–1 | How much farther ridges fade towards the horizon colour. |

## Dust and pollen (particles)

| Setting | Default | Range | Description |
|---|---|---|---|
| `particles.count` | 3000 | 0–50000 | Number of drifting motes. The buffers are allocated for the full 50,000 when particles are first shown, so changing the count never rebuilds them. |
| `particles.boxSize` | 22 | 4–100 | Metres across the box of air around the camera that the motes fill. |
| `particles.size` | 0.02 | 0.002–0.3 | Mote size in metres. |
| `particles.flowScale` | 0.25 | 0.01–2 | Size of the swirls in the air currents; higher gives smaller, busier eddies. |
| `particles.flowSpeed` | 0.12 | 0–2 | How quickly the air currents change. |
| `particles.drift` | 0.08 | 0–2 | Metres per second the motes drift on those currents. |
| `particles.damping` | 1.2 | 0–10 | How quickly motes settle back into the air currents after being pushed. |
| `particles.sparkRepulsionRadius` | 0.9 | 0–5 | Metres around the spark within which motes are pushed away. |
| `particles.sparkRepulsionStrength` | 3 | 0–20 | How hard they are pushed. |
| `particles.velocityCoupling` | 0.6 | 0–5 | How much motes near the spark are swept along in its wake. |
| `particles.glowRatio` | 0.06 | 0–1 | Share of motes that are glowing embers rather than dust. |
| `particles.colour` | `#c9b89a` | colour | Dust colour. Dust is only visible near the light. |
| `particles.glowColour` | `#ffb35c` | colour | Ember colour. |
| `particles.opacity` | 0.45 | 0–1 | Overall mote opacity. |
| `particles.ambientVisibility` | 0.12 | 0–1 | How visible dust stays away from the light, as a share of its brightness inside it. Embers ignore it. |
| `particles.glowIntensity` | 4 | 0–20 | Ember brightness. |

## Click pulse

A short click, a tap, a quick tap of Space, or pressing Enter sends a ring of light out from the spark. A click or Space press sends the pulse when it is released, as long as it was shorter than `input.clickMaxDuration`; holding longer brakes instead.

| Setting | Default | Range | Description |
|---|---|---|---|
| `pulse.speed` | 9 | 0.5–40 | Metres per second the ring expands. |
| `pulse.maxRadius` | 16 | 1–60 | Metres the ring travels before fading out. |
| `pulse.width` | 0.6 | 0.05–5 | Width of the ring in metres. |
| `pulse.intensity` | 3 | 0–20 | How brightly the ring lights the ground and contour lines. |
| `pulse.lightBoost` | 25 | 0–100 | Extra brightness added to the spark's light at the moment of the pulse. |
| `pulse.pushStrength` | 6 | 0–40 | How hard the ring pushes dust and embers outwards. |
| `pulse.cooldown` | 0.6 | 0.35–5 | Minimum seconds between pulses. Each pulse is one flash, so the lower limit keeps fast tapping to three flashes a second or fewer, as WCAG 2.3.1 requires. |

## Glow (post-processing)

| Setting | Default | Range | Description |
|---|---|---|---|
| `postprocessing.bloomEnabled` | true | true/false | The glow around bright things. Off on low quality. |
| `postprocessing.bloomStrength` | 0.65 | 0–5 | Strength of the glow. |
| `postprocessing.bloomRadius` | 0.5 | 0–1 | How far the glow spreads. |
| `postprocessing.bloomThreshold` | 0.3 | 0–2 | Brightness above which things start to glow. Higher limits glow to the brightest highlights. |

## Photographic textures

| Setting | Default | Range | Description |
|---|---|---|---|
| `textures.enabled` ↻ | true | true/false | Load photographic textures. When off, the procedural materials stay. |
| `textures.groundTile` | 2 | 0.5–10 | Metres covered by one repeat of the ground texture. |
| `textures.groundSaturation` | 0.55 | 0–1.5 | Colour strength of the ground. The source leaf litter is autumnal broadleaf, so it is toned down. |
| `textures.groundBrightness` | 0.9 | 0–3 | Ground brightness. |
| `textures.barkTileHeight` | 1.8 | 0.3–6 | Metres of trunk covered by one repeat of the bark texture, both up and around the trunk, so the bark has the same scale on thin and thick trees. A repeat seldom fits around a trunk a whole number of times, so the bark fades across the join at one side of each trunk. |
| `textures.branchBarkTileLength` | 2.4 | 0.25–6 | Size of one repeat of the bark texture on a branch, measured in the branch's circumference where it leaves the trunk. It sets the scale both along and around a branch, since the texture runs out around one side and mirrors back on the other. Unlike the trunk's, the branch's bark scales with its thickness. Smaller values make the bark finer. |
| `textures.barkSaturation` | 0.75 | 0–1.5 | Colour strength of the bark. |
| `textures.barkBrightness` | 1.1 | 0–3 | Bark brightness. |
| `textures.roughBarkShare` | 0.3 | 0–1 | Share of trees with rough fibrous bark all the way up; the rest have smoother bark above a rough base, or are [scribbly gums](#scribbly-gums). |
| `textures.stockingHeight` | 0.14 | 0–0.6 | Height of the rough bark "stocking" at the base, as a fraction of the tree's height. |
| `textures.rockTile` | 1.2 | 0.1–5 | Metres covered by one repeat of the sandstone texture. |
| `textures.rockBrightness` | 0.8 | 0–3 | Rock brightness. |
| `textures.rockRoughnessMin` | 0.8 | 0–1 | The least rough the photographic rock can be. The texture's roughness map is rescaled to run from this value up to fully rough, keeping its variation. The scanned rock is fairly glossy (its map averages about 0.67), so with 0 it mirrors the low moon as a bright blue-white glint along the tops facing the visitor. Higher values give dry, matt sandstone. |
| `textures.normalStrength` | 1 | 0–3 | Depth of the surface detail (bumps and grooves) on the ground, bark and rocks. |

## Downloads

These apply to every model and photographic texture. A file that is missing from the build is not retried.

| Setting | Default | Range | Description |
|---|---|---|---|
| `downloads.retries` | 2 | 0–5 | Times a failed model or texture download is tried again before the library gives up on it. A model that fails every attempt is never placed, and a texture set that does leaves its material procedural, until the forest restarts or the page is reloaded. The loading screen waits for the retries, up to `ui.loadingMaxWait`. |
| `downloads.retryDelay` | 2 | 0–30 | Seconds before the first retry. Each later wait is twice the one before, so with the defaults the retries start 2 and 6 seconds after the first failure. |

## Colours (palette)

Most of these colour the procedural materials; once photographic textures load they matter less for ground, bark and rock.

| Setting | Default | Description |
|---|---|---|
| `palette.background` | `#03050a` | Sky overhead. |
| `palette.skyHorizon` | `#0d1422` | Sky at the horizon; the farthest ridges fade towards it. |
| `palette.fog` | `#0a0f1a` | Colour things fade to with distance. Keep it close to the horizon colour. |
| `palette.ground` | `#211a13` | Procedural ground. |
| `palette.groundLitter` | `#3a2a1c` | Procedural leaf-litter patches. |
| `palette.trailDirt` | `#4a3c2e` | Procedural trail. |
| `palette.contour` | `#ffb35c` | The glowing contour lines on the ground. |
| `palette.barkLight` / `barkMid` / `barkDark` | `#d9cfbd` / `#a8927a` / `#5b4a3c` | Procedural bark tones. |
| `palette.foliage` | `#56604a` | Tint of the gum leaves. |
| `palette.grass` | `#6b6a45` | Tint of the grass. |
| `palette.rock` | `#3b3a38` | Procedural rock. |
| `palette.lichen` | `#d9cfbd` | The pale lichen flecks on the procedural rocks. |
| `palette.root` | `#3a281d` | Tree roots crossing the trail. |
| `palette.plantStem` | `#5d4d3d` | The stems and trunks of the native plants. |
| `palette.timber` | `#6e665a` | Weathered boardwalk timber and marker posts. |
| `palette.markerPlate` ⟳ | `#ddd8cc` | The plate on a trail marker. |
| `palette.markerArrow` ⟳ | `#1b1b1b` | The arrow on a trail marker. |
| `palette.markerEasy` ⟳ | `#2f8f4e` | The green circle for an easy trail. |
| `palette.markerIntermediate` ⟳ | `#2c5fb8` | The blue square for an intermediate trail. |
| `palette.markerDifficult` ⟳ | `#141414` | The black diamond for a difficult trail. |
| `palette.ridge` | `#080d18` | The nearest ridge silhouette. |
| `palette.moon` | `#e8ecf5` | The moon and its glow. |
| `palette.star` | `#edf3ff` | The stars. |
| `palette.fungusCap` | `#b8976c` | The light brown of the ghost fungi's cap tops, seen where the beam falls on them. |
| `palette.fungusGills` | `#d8ccb2` | The cream of the ghost fungi's gills and stems, seen where the beam falls on them. |
| `palette.stumpTop` | `#a89a86` | The weathered grey of a stump's sawn top, with darker growth rings, cracks and rim. |
| `palette.fungusCapCentre` | `#5e4632` | The darker, sooty brown in the sunken middle of each ghost fungus cap. |
| `palette.flyer` | `#04060a` | The flying foxes' silhouettes against the sky. |

## Atmosphere

| Setting | Default | Range | Description |
|---|---|---|---|
| `atmosphere.fogDensity` | 0.055 | 0–0.5 | How quickly the forest fades into darkness with distance. At the default, things 20 m away are mostly hidden. |
| `atmosphere.contourSpacing` | 0.18 | 0.02–2 | Metres of height between the contour lines on the ground. |
| `atmosphere.contourWidth` | 1.4 | 0.2–8 | Contour line width in pixels. |
| `atmosphere.contourIntensity` | 0.02 | 0–2 | Brightness of contour lines away from the spark. |
| `atmosphere.contourRevealIntensity` | 0.3 | 0–10 | Brightness of contour lines near the spark. |

## Quality and performance

| Setting | Default | Range | Description |
|---|---|---|---|
| `quality.pixelRatioMax` ⟳ | 2 | 0.5–3 | Upper limit on rendering resolution for high-density screens. Lower is faster and blurrier. |
| `quality.renderScale` ⟳ | 1 | 0.5–1 | Fraction of that resolution actually drawn, applied after `pixelRatioMax`, so a lower quality level saves work even on a screen at 100% scaling. The browser stretches the result to fill the window. |
| `quality.textureSize` ↻ | 1024 | 512 or 1024 | Photographic texture resolution to load. Only these two sizes are built, so no other value is accepted. |
| `quality.adaptive` ↻ | true | true/false | Step the quality level down when the frame rate drops and back up when there is headroom. Disabled when `?quality` is forced, and in `?test` mode. |
| `quality.severeFps` | 25 | 5–120 | Frame rate below which quality drops straight to low rather than one level. A level reached by stepping up still falls back only one level, to the level it came from. |
| `quality.lowerFps` | 45 | 10–120 | Frame rate below which quality steps down. One slow sample is enough. |
| `quality.upperFps` | 58 | 20–144 | Frame rate above which quality may step back up. |
| `quality.sampleSeconds` | 1 | 0.25–5 | Length of each frame-rate sample. |
| `quality.longestFrame` | 0.1 | 0.05–1 | The longest a single frame counts for in a sample, in seconds. A longer frame, such as a stall while a shader compiles or the gap while the tab was hidden, counts as this long, so one hitch does not step quality down. The measured frame rate therefore never falls below `1 / longestFrame`, so `lowerFps` must be greater than that, or a very slow device would never step down; a layer that breaks the rule falls back on both values. At the defaults the floor is 10 fps, below `lowerFps`, so a device that takes more than a second for each frame still steps down. |
| `quality.headroomSeconds` | 10 | 1–60 | How long every sample must stay above `upperFps` before quality steps up. |
| `quality.startSeconds` | 3 | 0–10 | Seconds after the loading screen lifts before the first sample, so the brief slowdown as the forest first appears does not step quality down. |
| `quality.settleSeconds` | 1 | 0–5 | Seconds after each step before the next sample, while the new level settles in. |
| `quality.retries` | 1 | 0–5 | How many times a level that quality has stepped down from may be tried again in a visit. A restart of the forest keeps this count. Each failed try costs a second or two of slow frames, so a device near the edge settles at the lower level. |
| `quality.minimumGain` | 0.1 | 0–1 | How much faster, as a share, the frame rate must be after a step down that leaves it below `lowerFps`. A step that gains less means a display or power-saving cap holds the frame rate, such as iOS Low Power Mode at 30 fps, so quality returns to the level it left and does not step down again in the visit. A step down that reaches `lowerFps` always stands. Neither a drop straight to low below `severeFps` nor a fall back from a level reached by stepping up is checked this way. |

## Accessibility

| Setting | Default | Range | Description |
|---|---|---|---|
| `accessibility.motionScale` | 1 | 0–1 | Scales parallax, sway, wind, particle motion, the discoveries' animation and flicker, the flying foxes' wingbeat, and how often eyes blink. It also slows the bus shelter scenes and the Yowie's darkness, but never below a fifth of their normal pace, because a scene must play out before another discovery can appear. At 0, eyes do not blink. The native plants' wind and sway also become slower, where the grass and trees only move less. 0.35 under reduced motion. |
| `accessibility.announceDiscoveries` | true | true/false | Announce discoveries to screen readers ("A kangaroo watches from the dark."), and the glinting eyes of a travel cue. |
| `accessibility.easyMovement` | false | true/false | Travel by toggling a ride rather than holding a key or dragging. The up arrow or the Ride button starts the ride, and the down arrow, Space or the Stop button stops it. While riding, the traveller keeps to the trail by itself. The ride halts at a discovery the resting pointer lines up with, until the pointer moves off it or the visitor presses the up arrow or Ride again. Set from the Comfort panel. |
| `accessibility.rideSpeed` | 0.5 | 0.1–1 | Speed of the easy-movement ride, as a share of `travel.maxSpeed`. |
| `accessibility.stopForEyes` | false | true/false | With easy movement on, the ride stops by itself once a travel cue is near enough for the light to reveal it if the visitor waits. Set from the Comfort panel. |

## Discoveries

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.revealProbability` | 0.8 | 0–1 | Chance that a pause reveals something. Set to 1 to test. |
| `discoveries.cueProbability` | 0.1 | 0–1 | Chance, for each metre travelled, that a discovery appears ahead as a travel cue: glinting eyes, or a hiker's or biker's light, out along the beam between `light.cueNearDistance` and `light.cueFarDistance`. Stopping for a cue or pointing at it notices it, and shining the beam on it then reveals it; ignoring it lets it pass by. A cue that a stop cannot reveal leaves, so the pause can bring a discovery of its own. Cues share the other rules: one discovery at a time, `minimumInterval` and the per-species cooldowns. The tent and the mountain bike never appear as cues. Set to 0 to turn cues off, or to 1 to test. |
| `discoveries.eyeshineFadeStart` | 0.7 | 0–1 | Fraction of `light.beamRange.moving` at which a discovery's eyes start to fade with distance, reaching nothing at the full reach. Lower values give a longer, gentler fade. The torch also puts eyes out as it lights the body (see `light.eyeshineBrightness`). |
| `discoveries.eyeSize` | 0.05 | 0.01–0.2 | Size of each eye's glint in metres on a model at scale 1. Far away a discovery's eyes are drawn larger than this, so they never shrink below a few pixels. The ambient eyes in the dark use the same size. |
| `discoveries.eyeIntensity` | 9 | 0–30 | Brightness of a discovery's eyeshine. |
| `discoveries.eyeBlinkPeriod` | 4.5 | 0.5–20 | Seconds between blinks, for discoveries and the ambient eyes alike. Each pair of eyes blinks at its own point in the period. Must not be less than `eyeBlinkLength`. |
| `discoveries.eyeBlinkLength` | 0.14 | 0–1 | Seconds each blink lasts. 0 turns blinking off. |
| `discoveries.rimColour` | `#ffd2a6` | colour | Colour of the outline the spark's light draws along the edges of a discovery, strongest near the spark. A pale peach, between the spark's orange and white, so a black animal such as the red-bellied black snake is not tinted brown. Each model can weaken its outline with `rim` in the model registry. |
| `discoveries.rimBrightness` | 0.5 | 0–3 | Scales the brightness of that outline on every discovery. 0 turns it off. |
| `discoveries.rimWidth` | 0.75 | 0.25–4 | How far the outline reaches in from a discovery's edges. 1.5 is roughly twice as wide and soft, 0.4 a thin, sharp line along the silhouette. |
| `discoveries.shine` | 0.3 | 0–1 | How much of each model's own gloss and metal is kept. Some bought models, such as the bat, are glossy or partly metal, which makes them shine like plastic in the torch's beam. 1 keeps the models as made, and 0 makes every discovery fully matte. |
| `discoveries.threatRise` | 3 | 0.1–20 | How quickly the snake rises as the spark comes close, as a damping rate per second. Higher is quicker. |
| `discoveries.threatSettle` | 0.8 | 0.1–20 | How quickly the snake lowers itself again once the spark moves away. Lower than `threatRise`, so it calms down slowly. |
| `discoveries.threatLift` | 1 | 0–2 | Scales the height of the snake's raised forebody. 0 keeps it flat while it still turns to face the spark. |
| `discoveries.threatTurn` | 1.2 | 0–1.6 | The largest turn of the snake's head and neck towards the spark, in radians. 0 keeps its head pointing straight ahead. |
| `discoveries.threatTurnRate` | 4 | 0.1–20 | How quickly the snake's head follows the spark, as a damping rate per second. |
| `discoveries.tongueFrom` | 0.6 | 0–1 | How roused the snake must be, from 0 at rest to 1 fully reared, before it starts to flick its tongue. |
| `discoveries.tongueInterval` | 1.6 | 0.2–10 | Seconds from the start of one burst of tongue flicks to the next. The first burst starts as the snake is roused past `tongueFrom`. |
| `discoveries.tongueFlicks` | 2 | 0–6 | Flicks in each burst. 0 keeps the tongue in. |
| `discoveries.tongueFlickTime` | 0.18 | 0.05–1 | Seconds each flick takes, out and back in. If a burst's flicks take longer than `tongueInterval`, the last is cut short as the next burst begins. |
| `discoveries.minimumInterval` | 2.5 | 0–120 | Minimum seconds between any two discoveries. A travel cue that leaves unrevealed when a pause begins does not count. |
| `discoveries.recentHistory` | 3 | 0–10 | How many recent discoveries are remembered for the variety rules. |
| `discoveries.recencyPenalty` | 0.35 | 0–1 | Each recent appearance multiplies a species' chance by this, so repeats become rarer. The most recent species is chosen again only when nothing else is available and its own `cooldown` has passed. |
| `discoveries.anchorsPerChunk` ⟳ | 30 | 0–80 | Candidate spots on the ground and in clearings per chunk. Tree bases, trunks and branches add more. |
| `discoveries.groundTrailNear` / `groundTrailFar` ⟳ | 2.4 / 14 | 0.5–14 / 1–40 | Range of distances, in metres, from the trail's centreline to a spot on the ground, where most ground animals stand. Nearer, one could stand in the visitor's way. Further away, few are in reach of the torch. |
| `discoveries.clearingTrailNear` / `clearingTrailFar` ⟳ | 7 / 20 | 0.5–14 / 1–40 | The same range for a spot in a clearing, which is the only place the tent stands. |
| `discoveries.clearingShare` ⟳ | 0.2 | 0–1 | The share of `anchorsPerChunk` that are clearings rather than spots on the ground. At 0 the tent never appears. |
| `discoveries.musicTrailReach` | 4.5 | 1–40 | Furthest from the trail's centreline, in metres, that the gramophone waits, so it is easy to stop for. Lower keeps it closer, but leaves it fewer spots. |
| `discoveries.foregroundDistance` | 6 | 1–30 | Metres from the camera within which a spot counts as foreground. |
| `discoveries.backgroundDistance` | 16 | 2–80 | Metres beyond which a spot counts as background. Between the two is midground. May not be less than `foregroundDistance`. |
| `discoveries.sightReach` | 1.8 | 1–5 | Farthest a discovery is placed from the camera, as a multiple of `backgroundDistance`. Beyond it fog and the trunks in between hide even a discovery that lights itself, such as the tent. May not be more than `selfLitDepartReach`. |
| `discoveries.selfLitDepartReach` | 2.5 | 1–6 | A leaving discovery that lights itself is removed once it is this multiple of `backgroundDistance` from the camera, where it has faded from view. Others leave by `departDistance`. |
| `discoveries.announceWait` | 2 | 0–10 | The longest, in seconds, that a found discovery's card, announcement, tally, statistic and tune wait for it to be well on screen. On a narrow screen, a discovery can be found off to the side, and the view turns towards it only once it is found. If the discovery is already on screen, there is no wait, and 0 never waits. |
| `discoveries.selfLitDwell` | 1.5 | 0–5 | Seconds a discovery that lights itself, such as the tent, must stay within the width of the screen before it counts as found. The time starts again whenever it leaves the screen. On a narrow screen the camera turns towards it so it can come into view. 0 counts it as soon as it is placed. |
| `discoveries.departDistance` | 7 | 0–30 | Once leaving, a discovery is removed when it is this many metres beyond the glow's edge and the torch no longer lights it at all, or once it is behind the camera. |
| `discoveries.departGrace` | 1.5 | 0–10 | Seconds of continuous travel before a discovery starts to leave. For a travel cue it only counts once the cue has been revealed. Until then, a cue leaves when it passes behind the camera or its eyes no longer catch the light, or during a pause that cannot reveal it, once the torch no longer shows it. |
| `discoveries.cueFadeTime` | 1 | 0–5 | Seconds over which the eyes of a cue that leaves unrevealed fade out before it is removed, so it never vanishes at once. It is removed only once the torch no longer shows its body. At 0 it is removed straight away. |
| `discoveries.viewMargin` | 0.55 | 0.2–1 | Discoveries are placed within this fraction of the field of view, horizontally and vertically, so they never appear at the screen's edges. |
| `discoveries.placementAspect` | 1 | 0.3–3 | On a screen narrower than this width-to-height ratio, such as a phone held upright, a pause discovery is placed as if the screen were this wide, and the camera turns to show it once it is revealed off the side. There the moving beam already fills the view, so the dark ring beside it that a pause reveals lies off the sides. Travel cues still keep to the screen. Wider screens are unaffected. Set it below the screen's ratio to keep pause discoveries on screen, at the cost of far fewer of them. |
| `discoveries.viewMarginAbove` | 0.85 | 0.2–1 | The vertical limit for animals in trees (on trunks and branches) when they sit above the camera. Looking up into a tree is natural, so this is larger than `viewMargin`, which lets branch animals appear more often. |
| `discoveries.trunkAnchorHeight` ⟳ | 1.6 | 0.5–6 | Metres above the ground where koalas and sugar gliders cling to a trunk. Lower is better lit by the spark, which floats under a metre above the ground. |
| `discoveries.branchAnchorMaxHeight` ⟳ | 3 | 1–12 | Highest spot, in metres above the ground, for an animal on a branch. A tree whose lowest branch is higher offers no branch spot, though it may get a dead stub instead (see `perchShare`). Higher spots sit near the top of the screen and get little light. |
| `discoveries.perchShare` ⟳ | 1 | 0–1 | The chance of each dead stub on a tree whose branches are out of reach. Stubs are perches for possums, frogmouths, boobooks, cockatoos and crimson rosellas, and the garden orb-weaver hangs its web below them. Set to 0 for no stubs. |
| `discoveries.perchesPerTree` ⟳ | 2 | 0–3 | How many dead stubs a tree whose branches are out of reach can have. The stubs share out the height range up to `branchAnchorMaxHeight`, one band each from the bottom, and point to alternate sides of the trail, so an animal on one never touches another. |
| `discoveries.bodyClearance` ⟳ | 0.4 | 0–2 | Metres of room kept around every spot when the forest is generated, before any species is chosen. Spots on the ground closer than this to a trunk, rock or dead stub are dropped, a tree's base spot sits this far out from the flared bark, and a perch's seat sits this far along the stub from the bark. Each species' `footprint` then adds room for its own size when it is placed. A dead stub is overhead, where a body is narrow, so it is kept this far from a spot rather than a whole footprint. Ghost fungi and vermilion grisettes closer than this to a spot on the ground are left out. |

### The orb-weaver's web

The garden orb-weaver's web hangs in the corner between a dead stub and its trunk. The marked settings decide where webs can hang. The rest decide how a web is woven and lit.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.web.radiusMin` / `radiusMax` ⟳ | 0.22 / 0.42 | 0.15–0.8 | Range of distances, in metres, from a web's hub to the nearest edge of the space between its supports. Each web is given a size in this range. Where there is less room, the web is as large as fits, and below the minimum there is no web. Raising the minimum to 0.25 halved how often the spider could be placed. |
| `discoveries.web.gap` ⟳ | 0.05 | 0–0.3 | Metres kept between that space and the stub and trunk. |
| `discoveries.web.groundClearance` ⟳ | 0.45 | 0–2 | Lowest height above the foot of the tree, in metres, at which a thread can be tied to the trunk. |
| `discoveries.web.trailClearance` ⟳ | 1.3 | 0.5–5 | Webs keep at least this many metres from the trail's centreline, so they never cross the visitor's path. |
| `discoveries.web.clearance` ⟳ | 0.1 | 0–0.5 | Metres of room kept between a web and everything except the stub and trunk it hangs from. It leaves space for the web to move and for the spider's body. |
| `discoveries.web.viewAngle` | 60 | 5–90 | A web is chosen only if the visitor will come to rest within this many degrees of straight in front of it. A lower angle shows webs more squarely but less often. |
| `discoveries.web.nearDistance` / `farDistance` | 3 / 10 | 0–10 / 1–20 | How near and how far, in metres, the visitor may come to rest from a web. Nearer, the whole web may not fit on screen. Further away, the spider is hard to make out. |
| `discoveries.web.radials` | 28 | 12–48 | About how many threads run from the hub to the frame. Eight of them run under the spider's feet. A change to this, the spacing or the irregularity shows on the next web. |
| `discoveries.web.spiralSpacing` | 0.014 | 0.005–0.1 | Average distance between turns of the sticky spiral, in metres. A fine spiral reads as haze from a distance. |
| `discoveries.web.irregularity` | 0.5 | 0–1 | How uneven the web is: how far its threads stray and how many are missing or sag. At 0 it looks like a diagram. |
| `discoveries.web.threadWidth` | 0.0015 | 0.0001–0.01 | Width of a thread in metres. Where it is narrower than `threadPixels` on screen, the thread is drawn fainter to match, so a lower value makes a distant web fainter. |
| `discoveries.web.threadPixels` | 1 | 0.5–3 | The narrowest a thread is drawn, in pixels, before its edges are softened. Lower values can make distant threads shimmer. |
| `discoveries.web.colour` | #dfe6f0 | hex colour | Colour of the silk, which the torch's warm light tints. |
| `discoveries.web.brightness` | 0.5 | 0–1 | The brightest a thread can be. The web gives off no light of its own, and it is blended rather than added, so crossing threads never build up past this. Keep it low enough that the web does not bloom. |
| `discoveries.web.torchShare` | 0.25 | 0–1 | The fraction of the torch's light the web takes. A higher value brings the threads closer to `brightness` in dim light. |
| `discoveries.web.sheen` | 0.4 | 0–1 | How much a thread's brightness depends on its angle to the light and the view. At 0 every thread is lit alike. At 1 only threads square to the light show. |
| `discoveries.web.glintSharpness` | 12 | 1–100 | How narrow the range of angles that catch the light is. Higher values give fewer, sharper glints. |
| `discoveries.web.swayDistance` | 0.012 | 0–0.1 | How far the hub, and the spider on it, can move out of the web's plane, in metres. The movement fades to nothing where the threads are tied. Keep it below `clearance`. |
| `discoveries.web.swaySpeed` | 0.9 | 0–5 | How quickly the web sways, in radians per second. `accessibility.motionScale` slows it. |

### The bus shelter's sites

A bus shelter stands beside the trail with its opening facing it. Each chunk of forest has at most one site for a shelter, found when the chunk is generated, and native plants keep out of it whether or not a shelter ever stands there. Its size comes from the real shelter's drawing, so it is not a setting.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.busShelter.attempts` ⟳ | 8 | 0–40 | How many spots in each chunk are tried before giving up. With 8, about 85% of chunks have a site that stays clear of the chunks beside it. Each try costs little, but each extra one finds a site in fewer of the chunks that still lack one. 0 gives no sites. |
| `discoveries.busShelter.trailNear` / `trailFar` ⟳ | 1.2 / 3.5 | 0.5–8 | Range of distances, in metres, from the trail's centreline to the nearest point of the shelter's wall. Nearer, the visitor would brush it. Further away, trees come between the trail and the opening. |
| `discoveries.busShelter.margin` ⟳ | 0.3 | 0–1 | Metres of room kept between the shelter's wall and every trunk, branch, dead stub, rock, stump and trail feature around it. |
| `discoveries.busShelter.maxFall` ⟳ | 0.15 | 0–1 | How far, in metres, the ground round the wall may rise or fall from the ground at its centre. The wall stands 0.15 m into the ground, so it hides a fall that far. |
| `discoveries.busShelter.viewAngle` | 75 | 5–90 | How far round from straight in front of the opening, in degrees, the visitor may come to rest and still have a shelter placed. The scenes play on and above the bench, so the visitor must be able to see in. |
| `discoveries.busShelter.nearDistance` / `farDistance` | 3 / 14 | 0–15 / 1–25 | Range of distances, in metres, from where the visitor comes to rest to the middle of the shelter. Nearer, the shelter fills the view. Further away, the shadow on the back wall is too small to read. No trunk or stub may stand between the visitor and the bench. |
| `discoveries.busShelter.cooldown` | 240 | 0–900 | Seconds after any bus shelter scene is shown before another shelter scene of any kind may be placed, so a shelter the visitor passed without finding is not followed straight away by another. Each scene's own `cooldown` still applies as well. |
| `discoveries.busShelter.notBefore` | 12 | 0–200 | How many discoveries a visitor must have found, on this visit and earlier ones, before any bus shelter may appear. |
| `discoveries.busShelter.gap` | 30 | 0–500 | How many more discoveries a visitor must find after finding a bus shelter, on any visit, before another may appear. |
| `discoveries.busShelter.overdue` | 40 | 0–500 | How many discoveries a visitor may find without a bus shelter, on this visit and earlier ones, before one is overdue. An overdue shelter stands ahead at the first site the visitor comes up to as they travel, without their having to stop. If they pass it without finding it, another follows after `cooldown`. `notBefore` and `gap` still hold a shelter back, however low this is. |
| `discoveries.busShelter.torchDistance` | 16 | 0–30 | How near, in metres, the spark comes to an overdue shelter ahead before the torch turns from the trail to light it. On a narrow screen the view turns with it. It turns back once the visitor has passed, or once they have stopped and the scene has played, and then stays with the visitor as they set off. At 0 the torch never turns, and most visitors ride past in the dark. |

### The shadow passenger

The bench of an empty shelter holds only a passenger's shadow on the back wall. The passenger looks away down the trail until the torch has lit the inside for the species' `findTime`. A moment later the head turns to follow the spark, and the card appears. A few seconds after that, the passenger shuffles along the bench, away from the visitor, to make room. The passenger is a set of invisible shapes, and the inside of the shelter darkens the torch's light where the shapes block it, so the shadow moves as the spark moves. Every time below is in motion time, so it all slows under reduced motion.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.shadow.followDelay` | 0.6 | 0–3 | Seconds between the scene starting and the head beginning to turn. The card appears as it turns. |
| `discoveries.shadow.followRate` | 2.5 | 0.1–10 | How quickly the head turns towards the spark, as a rate per second. Lower values read as a slow, deliberate look. |
| `discoveries.shadow.turnLimit` | 80 | 0–120 | How far, in degrees, the head turns from facing straight out of the shelter. |
| `discoveries.shadow.lookAway` | 80 | 0–120 | How far, in degrees, the passenger looks off to the side, away from the visitor, while waiting. The shadow then shows a profile, so the turn towards the spark is plain to see. |
| `discoveries.shadow.shuffleAfter` | 4 | 0–30 | Seconds after the head first turns before the passenger shuffles along the bench. |
| `discoveries.shadow.shuffleDistance` | 0.45 | 0–0.8 | How far, in metres, the passenger moves along the bench in all. |
| `discoveries.shadow.shuffleSteps` | 3 | 1–6 | How many small shuffles the move is made in. The reduced-motion layer makes it one. |
| `discoveries.shadow.shuffleStepTime` | 0.45 | 0.1–3 | Seconds each shuffle takes. The passenger lifts a little off the seat during it. |
| `discoveries.shadow.shuffleRest` | 0.5 | 0–3 | Seconds between shuffles. |
| `discoveries.shadow.softness` | 0.12 | 0–0.5 | The radius, in metres, of the light the shadow is cast from. Larger values give softer edges, which widen further from the passenger. 0 gives hard edges. |
| `discoveries.shadow.darkness` | 0.85 | 0–1 | How much of the torch's light the shadow blocks. The pale outline the torch draws on edges is left alone, so the wall still reads inside the shadow. |

### The Bogong moths

Hundreds of Bogong moths rest packed on the upper back wall of a shelter and the roof beside it. Once the torch has lit the inside for the species' `findTime`, their wings flicker in a ripple from the middle of the patch outwards, and they take off in turn, pour out of the opening and circle the spark. The card appears as the first of them reach it. They follow the spark as it moves, and once it is further than `followReach` from the shelter, or `reachMargin` beyond where it stood when they stirred if that is further, they peel away in a stream towards the ranges and fade into the dark, leaving a few behind on the wall. Each moth's whole flight is worked out in the vertex shader from the scene's clock, so the swarm needs no compute pass and draws the same on the WebGL2 fallback. Every time below is in motion time, so it all slows under reduced motion.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.moths.count` | 480 | 0–600 | How many moths rest in the shelter. Fewer moths make a smaller patch round its middle. The buffers hold 600, so changing the count never rebuilds them. |
| `discoveries.moths.flickerTime` | 1.2 | 0–5 | Seconds each moth flickers its wings before it takes off. |
| `discoveries.moths.rippleTime` | 3 | 0–5 | Seconds the stirring takes to spread from the middle of the patch to its edge, which spreads the take-offs into a stream. |
| `discoveries.moths.flyTime` | 3.2 | 0.2–5 | Seconds a moth takes to fly from the wall, out through the opening, to the spark, give or take a fifth. Longer flights keep the stream from the shelter in view. |
| `discoveries.moths.circleRadius` | 0.5 | 0.2–3 | The typical radius, in metres, of a moth's circle round the spark. The spark rests about a metre in front of the camera, so a larger circle fills the view. |
| `discoveries.moths.circleSpeed` | 1.8 | 0–6 | How fast, in metres per second, the moths fly round their circles. A third of them circle the other way. |
| `discoveries.moths.followReach` | 6 | 0.5–30 | How far, in metres across the ground, the spark may be from the shelter before the moths leave it. Until then they keep circling it, however long the visitor stays. The shelter is kept, even once the visitor has passed it, until the spark is out of reach and the moths have had time to fade out, and nothing else is placed meanwhile. |
| `discoveries.moths.reachMargin` | 2 | 0–10 | How much further, in metres, than where the spark stood when the moths stirred it may go before they leave, when that is further than `followReach`. Without it, a shelter found from further off than `followReach` would send its moths away the moment they stirred, before any had taken off. |
| `discoveries.moths.leaveBearing` | 270 | 0–360 | The compass bearing the swarm leaves on, taking the trail's general direction (+z) as north. 270 sends it west, towards the Brindabellas. |
| `discoveries.moths.leaveSpeed` | 3.5 | 0.5–10 | How fast, in metres per second, the moths stream away. |
| `discoveries.moths.leaveSpread` | 2.5 | 0–10 | Seconds over which the moths peel away from the circle, one after another. |
| `discoveries.moths.leaveDistance` | 14 | 1–40 | How far, in metres, a moth flies away before it has faded out. It begins to fade at 60% of this. |
| `discoveries.moths.stayBehind` | 0.12 | 0–1 | The share of moths that flicker but never take off. A moth that has not taken off when the swarm leaves also stays. |
| `discoveries.moths.flapRate` | 14 | 0–40 | Wing beats per second in flight. |
| `discoveries.moths.cameraClearance` | 0.4 | 0–3 | The nearest, in metres, a moth comes to the camera. Moths pass close in front of it, but never through it. |
| `discoveries.moths.torchScale` | 2 | 0–5 | How strongly the torch lights the moths, as a multiple of the species' `torchShare`, so they catch the beam on their way out of the shelter. |

### The burning airman

Once the torch has lit the inside of the shelter for the species' `findTime`, a match flickers on its back wall. Then a figure wreathed in flame comes running out of the dark beyond the shelter, dives head first in through a side window, lands inside and runs out of the opening, across the trail ahead of the visitor and on into the trees, shedding embers that drift down and glow along the way it went, and fades out. Its flames flare up as it appears, and the card appears with it. The director works out its route once, as the scene starts: it comes in through the window whose far side is further from the spark, so it never passes between the visitor and the spark, and it crosses the trail at least `crossAhead` beyond the spark, so the figure passes in front of the visitor rather than over the spark, and runs on along a line clear of trunks, rocks and stumps. With no clear line into the trees, it runs along the trail's far edge instead. The figure keeps the colours of its flying coat, helmet and boots, lit warmly by its own flames, and its scarf and goggles hide its face. Every time below is in motion time, so it all slows under reduced motion.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.airman.flickerTime` | 1.5 | 0–5 | Seconds the match flickers inside before the figure appears. |
| `discoveries.airman.runSpeed` | 3 | 0.5–10 | How fast, in metres per second, the figure runs. |
| `discoveries.airman.crossAhead` | 4 | 1–15 | The least distance, in metres along the trail beyond the spark, at which the figure crosses it. It may cross up to 10 m further on, where that is nearer the shelter. |
| `discoveries.airman.runDistance` | 20 | 3–40 | How far, in metres, the figure runs on past the trail before it has faded out. |
| `discoveries.airman.fadeDistance` | 5 | 0.5–20 | The last stretch of the run, in metres, over which its flames die down and it fades. |
| `discoveries.airman.emberRate` | 40 | 0–100 | Embers shed each second of the run. The buffers hold 400, so a run long enough to shed more sheds them more thinly, still all the way to its end. |
| `discoveries.airman.emberLife` | 4 | 0.5–15 | Seconds an ember glows before it dies. |
| `discoveries.airman.emberFall` | 0.3 | 0–2 | How quickly the embers sink once thrown up from the flames. |
| `discoveries.airman.flameIntensity` | 0.7 | 0–10 | How brightly the flames and embers burn. The brighter they are, the more the bloom spreads them, from `postprocessing.bloomThreshold` up. |
| `discoveries.airman.fireLight` | 3 | 0–20 | How strongly the flames light the forest round the figure: trunks, ground, plants, rocks and the shelter. It flickers with the flames and dies with them. 0 leaves the forest dark and the figure lit only by itself. |
| `discoveries.airman.fireReach` | 7 | 1–20 | How far, in metres, the flames' light reaches. It fades smoothly to nothing there. |
| `discoveries.airman.fireColour` | `#ff8a3c` | colour | The colour of the flames' light on the forest. |
| `discoveries.airman.haze` | 0.3 | 0–3 | The strength of a soft, warm haze drawn over and round the figure's body, apart from the flames' own brightness. It shows on every quality level, including low, where the bloom is off. 0 turns it off. |

### The Yowie

Once the torch has lit the inside of the shelter for the species' `findTime`, the huge figure hunched on the bench waits `waitTime`, then lifts its head, rises and lunges out at the spark, its right arm reaching for it, and its hand closes over it. As the hand closes, the visitor is knocked out. The view shakes violently by `shake` and the eyes close, while the light goes out: the glow, the beam, the spark and its trail all fade to nothing over `smotherTime`, so every material and every rule for finding things agrees it is dark. The screen then stays completely black for `darkTime`, and the shelter and the Yowie are removed. Over `wakeTime` the visitor comes round on empty forest: the eyes flutter open, the view is blurred by `wakeBlur` with a drifting double image, and it sways by `sway`, all clearing as the light comes back. The card appears once the visitor has fully come round. Travel stops from the start of the lunge until the visitor starts to come round, and nothing new is placed until they have. The eyes are drawn in the bloom pipeline, which is used while they show even on quality levels with the bloom off. The Yowie comes only in a shelter near enough to lunge from. A visitor who walks away while it stirs is not lunged at: it settles back to wait for the torch again. Every time below is in motion time, so it all slows under reduced motion.

| Setting | Default | Range | Description |
|---|---|---|---|
| `discoveries.yowie.waitTime` | 1.5 | 0–10 | Seconds the Yowie sits in the light, once found, before it lunges. |
| `discoveries.yowie.lungeTime` | 1.6 | 0.2–5 | Seconds from the first lift of its head until its hand closes over the spark and the light starts to go out. The lunge clip is about five seconds long, so this plays it about three times as fast; raise it if the rise looks hurried. |
| `discoveries.yowie.riseBlend` | 0.5 | 0–2 | Seconds over which the sitting pose blends into the lunge as it begins, since the two clips do not start in quite the same pose. 0 switches at once. |
| `discoveries.yowie.smotherTime` | 0.6 | 0–2 | Seconds the light takes to go out as the hand closes, while the view shakes and the eyes close. |
| `discoveries.yowie.darkTime` | 2.5 | 0–5 | Seconds the screen stays completely black while the visitor is out, during which the Yowie and its shelter are removed. |
| `discoveries.yowie.wakeTime` | 4 | 0–10 | Seconds the visitor takes to come round: the eyes flutter open, the blur and sway clear, and the light comes back. |
| `discoveries.yowie.shake` | 0.05 | 0–0.3 | Radians the view is jolted about each way, many times a second, as the hand closes. 0 turns the shake off. |
| `discoveries.yowie.sway` | 0.08 | 0–0.3 | Radians the view slowly rolls and tilts as the visitor comes round, settling by the end of `wakeTime`. 0 turns the sway off. |
| `discoveries.yowie.wakeBlur` | 0.015 | 0–0.05 | How far the view is blurred and doubled as the visitor comes round, as a share of the screen's height. It clears over the second two thirds of `wakeTime`. 0 leaves the view sharp. |
| `discoveries.yowie.reach` | 9 | 3–25 | The furthest, in metres, from the visitor that a shelter holding the Yowie may stand, so its lunge to the spark stays believable. It is nearer than `busShelter.farDistance`, which makes the Yowie rarer still. |
| `discoveries.yowie.lunge` | true | true/false | Whether the Yowie rises and lunges at the spark. Off, as under reduced motion, it stays seated, lifting its head and raising its hand towards the spark as the light goes out. |

### Per species

Each species has the same eleven settings under `discoveries.types.<name>`:

- **`enabled`** turns the species on or off.
- **`weight`** sets how common it is relative to the others. The garden orb-weaver's is high because its web needs a particular kind of spot, so it can be placed in only about a fifth of pauses. The crimson rosella's is also high, twice the kangaroo's, because it is asleep: it has no eyeshine and never appears as a travel cue, so stopping is the only way to find it.
- **`minimumPause`** (seconds) sets how long a pause it needs. A longer minimum places it where the beam of the pause before that minimum does not yet reveal it.
- **`cooldown`** (seconds) is the time before the same species can appear again.
- **`scaleMin`** and **`scaleMax`** vary the size of each appearance. The snake's model lies in an S-curve about half as long end to end as along its body, so its 1.1 to 1.4 makes a large adult 1.6 to 2 m long.
- **`footprint`** (metres at scale 1) is the radius of a circle that holds the model however it is turned. The garden orb-weaver's covers only the spider. It also sets how much room the view of the spider needs, and its web has its own room check. A spot is only used when that circle, at `scaleMax`, keeps clear of every trunk, rock, root and boardwalk timber in the active chunks, including those just over a chunk boundary. Its own tree does not count for a spot at a tree's foot. For an animal up a tree, the footprint is a sphere resting on its spot, which must keep clear of the trunks and branches of other trees and of its own tree's branches, apart from a living branch it sits on. A branch animal must also keep clear of its own trunk. Foliage is ignored. A larger footprint keeps the species further from things but leaves it fewer places to appear. The tent's covers its guy ropes and pegs as well as its canvas. Its campfire, a few metres from the tent towards the trail, gets a circle of its own that must keep clear in the same way.
- **`trunkClearance`** (metres at scale 1) is how far the middle of a koala or sugar glider sits out from the bark of the trunk it clings to. The sugar glider's model grips with its feet a few centimetres behind its belly, so its value is well under half its depth: its feet press a little into the bark and its body sits close to it. The koala's value is set by eye, because its measured depth includes its outstretched limbs. It is multiplied by each appearance's scale, and species that never cling to a trunk ignore it.
- **`torchShare`** is the fraction of the torch's light the species receives, from 0 to 1. An upright animal faces the torch square on and takes its full strength, while the ground it stands on takes it at a glancing angle, so a pale animal would glare white beside the ground. Every species takes 0.25 except the garden orb-weaver, which takes 0.16, because more light washes out the markings on such a small animal. Lower it for a species that looks too bright in the beam. 1 lights it like everything else.
- **`findBrightness`** is how many times `light.eyeshineBrightness` the torch must light the species to put its eyes out and find it. A pause discovery is also placed only where waiting will give it at least a quarter more light than that. Higher values suit a small, dark species, but leave fewer places for it. The garden orb-weaver's is 2, because at 1 it counted as found at the dim edge of the beam, where it could hardly be seen. It was 4 at first, which left few places for it. A self-lit discovery ignores it.
- **`findTime`** (seconds) is how long the torch must keep lighting all of it that brightly before it counts as found. The time starts again whenever the light falls below that. At 0 it counts at once, even if the beam is only sweeping past. A self-lit discovery uses `discoveries.selfLitDwell` instead.

| Species | `weight` | `minimumPause` | `cooldown` | `scaleMin`–`scaleMax` | `footprint` | `trunkClearance` | `torchShare` | `findBrightness` | `findTime` |
|---|---|---|---|---|---|---|---|---|---|
| `kangaroo` | 1 | 0.8 | 8 | 0.9–1.1 | 0.9 | 0 | 0.25 | 1 | 0 |
| `possum` | 0.8 | 1 | 12 | 0.9–1.1 | 0.3 | 0 | 0.25 | 1 | 0 |
| `wombat` | 0.7 | 1 | 12 | 0.9–1.1 | 0.55 | 0 | 0.25 | 1 | 0 |
| `goanna` | 0.6 | 1 | 12 | 0.85–1.15 | 0.85 | 0 | 0.25 | 1 | 0 |
| `echidna` | 0.6 | 0.8 | 12 | 0.9–1.1 | 0.22 | 0 | 0.25 | 1 | 0 |
| `koala` | 0.5 | 1.2 | 15 | 0.9–1.1 | 0.25 | 0.15 | 0.25 | 1 | 0 |
| `frogmouth` | 0.5 | 1.2 | 15 | 0.9–1.1 | 0.15 | 0 | 0.25 | 1 | 0 |
| `boobook` | 0.5 | 1.2 | 15 | 0.9–1.1 | 0.12 | 0 | 0.25 | 1 | 0 |
| `cockatoo` | 0.5 | 1 | 15 | 0.9–1.1 | 0.22 | 0 | 0.25 | 1 | 0 |
| `redBellyBlackSnake` | 0.6 | 0.8 | 12 | 1.1–1.4 | 0.45 | 0 | 0.25 | 1 | 0 |
| `emu` | 0.5 | 1.2 | 15 | 0.9–1.1 | 0.6 | 0 | 0.25 | 1 | 0 |
| `crimsonRosella` | 2 | 1.2 | 15 | 0.9–1.1 | 0.1 | 0 | 0.25 | 1 | 0 |
| `gardenOrbWeaver` | 3 | 1.2 | 15 | 0.9–1.1 | 0.1 | 0 | 0.16 | 2 | 1 |
| `hiker` | 0.4 | 1.5 | 30 | 0.95–1.05 | 0.4 | 0 | 0.25 | 1 | 0 |
| `lyrebird` | 0.35 | 1.5 | 20 | 0.9–1.1 | 0.45 | 0 | 0.25 | 1 | 0 |
| `sugarGlider` | 0.35 | 1.2 | 20 | 1.3–1.5 | 0.12 | 0.03 | 0.25 | 1 | 0 |
| `mountainBike` | 0.3 | 1 | 30 | 1–1 | 0.95 | 0 | 0.25 | 1 | 0 |
| `biker` | 0.3 | 1.5 | 30 | 0.95–1.05 | 1.45 | 0 | 0.25 | 1 | 0 |
| `tent` | 0.25 | 2 | 45 | 1–1 | 1.6 | 0 | 0.25 | 1 | 0 |
| `music` | 1.5 | 1.5 | 60 | 1.1–1.25 | 0.4 | 0 | 0.25 | 1 | 0 |
| `shadowPassenger` | 5 | 1.2 | 90 | 1–1 | 1.37 | 0 | 0.2 | 1 | 1 |
| `bogongMoths` | 3 | 1.2 | 90 | 1–1 | 1.37 | 0 | 0.2 | 1 | 1 |
| `burningAirman` | 3 | 1.2 | 90 | 1–1 | 1.37 | 0 | 0.2 | 1 | 1 |
| `yowie` | 1.5 | 1.2 | 180 | 1–1 | 1.37 | 0 | 0.2 | 1 | 1 |

The `music` discovery is a gramophone on a stump. If the gramophone model fails to load, the type never appears. It stands on the ground or at a tree's foot within 4.5 m of the trail. Its notes glimmer from beyond the spark's light, as eyes do, and grow a little while they glimmer so they read as notes rather than eyes; it can also appear ahead as a travel cue. Revealing one unlocks the next hidden tune in the music player. While the spark stays in front of it, a message names the tune, and a click, tap or Enter switches the music to it, starting the music if it was off. That press sends no pulse; instead a small record player pops up above the hint, swaps its record and names the tune now playing. Once every tune has been found it stops appearing. While Feck Off AI mode is on, it unlocks only tunes that are not AI-generated, and stops appearing once those are all found.

The `shadowPassenger` discovery is an empty bus shelter beside the trail with a passenger's shadow on its back wall. It is a full-size shelter, so its scale is fixed at 1 and its footprint is the shelter's own radius. The light rules measure the inside of the shelter rather than its wall, and only from in front of its opening, so it counts as found once the torch has lit the inside from in front for its `findTime` of 1 second. Its card then waits until the passenger's head turns (see [The shadow passenger](#the-shadow-passenger)).

The `bogongMoths` discovery is the same shelter with Bogong moths packed on its upper back wall. It is placed, measured and found in the same way, and its card waits until the first moths reach the spark (see [The Bogong moths](#the-bogong-moths)).

The `burningAirman` discovery is the same shelter again, through which a figure in flames dives and runs off into the trees. It is placed, measured and found in the same way, and its card waits until the figure appears (see [The burning airman](#the-burning-airman)). The figure is a model generated in Tripo, and runs with a panicked clip made on the spot, which the scene moves along the route.

The `yowie` discovery is the same shelter again, with a huge hairy figure hunched on its bench that lunges at the spark and puts the light out (see [The Yowie](#the-yowie)). It has half the weight of the moths and the airman and twice their cooldown, and its card waits until the visitor has come round. The figure is a Tripo model with a clip of it sitting hunched and a clip of the lunge, which the scene plays at the pace `lungeTime` sets, carrying the figure out towards the spark and turning its arm to reach it.

The four shelter scenes are meant as a rare surprise, close to an Easter egg. None appears until the visitor has found `discoveries.busShelter.notBefore` discoveries, on this visit and earlier ones, and after one is found none appears for another `busShelter.gap`. The first is always the shadow passenger, whose story introduces the shelters, and after that each comes as a scene the visitor has not yet seen, until they have seen all four. The shadow passenger's weight is the highest allowed, as it is the only scene on offer for a visitor's first shelter. Their weights are higher than an animal's, but they matter less than they seem: a shelter needs a site in just the right place in front of the visitor as they pause, and only a few pauses have one, so where a shelter can stand limits it far more than its weight. Over 150 to 300 simulated seeds of six pauses each, shelters made about 1 in 100 finds at weights from 0.3 to 1.5 and about 1 in 55 at 4.5. At a stop, only about 1 in 20 has a site for a shelter in view, so on stops alone a visitor who had met `notBefore` still waited about 170 finds for their first. Shelters therefore also come while travelling: once a visitor has gone `busShelter.overdue` finds without one, the next is placed ahead of them on the trail and the torch turns to it, so they find it without stopping. In 24 simulated 10-minute visits that never stopped, by visitors already overdue, every one found a shelter within about a minute. The Yowie is the exception, as it lunges only at a visitor who has stopped.

Where each species can appear (on the ground, on a trunk, on a branch, in a clearing or on a web, and at what distance) is fixed in code, in `src/experience/discoveries/definitions.ts`, because it depends on the animal rather than on taste.

## Ambient life

| Setting | Default | Range | Description |
|---|---|---|---|
| `ambient.eyeshineIntervalMin` / `eyeshineIntervalMax` | 4 / 14 | 0.5–120 / 0.5–240 | Seconds between pairs of eyes appearing in the dark. |
| `ambient.eyeshineDurationMin` / `eyeshineDurationMax` | 2.5 / 6 | 0.5–20 / 0.5–30 | Seconds each pair of eyes stays before vanishing. They also vanish if the light reaches them. |
| `ambient.eyeshineFadeIn` / `eyeshineFadeOut` | 0.4 / 0.7 | 0.05–5 / 0.05–5 | Seconds a pair of eyes takes to fade in when it appears and to fade out before it vanishes. |
| `ambient.eyeshineMaximum` | 2 | 0–8 | Most pairs of eyes visible at once. 0 turns free eyeshine off; discoveries still show it. |
| `ambient.eyeshineIntensity` | 7 | 0–20 | Brightness of the eyes. Their size and blink come from `discoveries.eyeSize`, `eyeBlinkPeriod` and `eyeBlinkLength`. |
| `ambient.eyeshineDarkStart` / `eyeshineDarkEnd` | 1.9 / 4.5 | 1–6 / 1–10 | Eyes appear on a spot between these multiples of the glow's radius from the spark, in the darkness beyond it and out of the beam. While moving that is about 3.8 to 9 m. |
| `ambient.eyeshineStartled` | 1.4 | 0.5–6 | Eyes vanish once the spark comes within this multiple of the glow's radius of them, or the torch lights them at a third of `light.eyeshineBrightness`. Must not be greater than `eyeshineDarkStart`, or every pair of eyes would appear already startled. |
| `ambient.eyeshineWarmShare` | 0.7 | 0–1 | Share of eyes drawn in `eyeshineWarm`; the rest are `eyeshineCool`. |
| `ambient.eyeshineWarm` | `#ff8a4a` | colour | Colour of most eyeshine, as in possums and kangaroos. |
| `ambient.eyeshineCool` | `#c8ff9a` | colour | Colour of the rest. |
| `ambient.fungusShare` ⟳ | 0.14 | 0–1 | Share of trees with glowing ghost fungus at their base. |
| `ambient.fungusPerClusterMin` / `fungusPerClusterMax` ⟳ | 2 / 12 | 0–20 | Range of caps in each cluster, chosen afresh for each one. They overlap in tiers up one side of a trunk's foot or a stump. |
| `ambient.fungusIntensity` | 0.2 | 0–5 | Brightness of the fungus glow, at full strength on the gills. |
| `ambient.fungusCapGlow` | 0.12 | 0–1 | How brightly the tops of the caps and the stems glow, as a share of the gills. The real fungus glows mostly from its gills. |
| `ambient.fungusTorchShare` | 0.2 | 0–1 | The fraction of the torch's light that the ghost fungus receives, like `rocks.torchShare`. Lower it if the pale caps glare in the beam. It does not change the fungus's own glow. |
| `ambient.fungusTorchFade` | 0.95 | 0–1 | How much the beam drowns the fungus's glow, as a torch does to eyes used to the dark, so the caps show their brown and cream where it falls. 0 keeps the glow in the beam. The spark's own glow does not drown it, or the fungus would stop glowing whenever the spark came near. |
| `ambient.fungusColour` | `#c4e090` | colour | Colour of the brightest fungus glow on the gills, and of the light it casts around it. |
| `ambient.fungusDeepColour` | `#4a7a5e` | colour | The deeper green the glow fades to on the cap tops and stems, near the stems and in the dimmer patches of the gills. |
| `ambient.fungusGlowVariation` | 0.8 | 0–1 | How patchy the glow is: brighter and yellower in places, dimmer and deeper green in others, and different from cap to cap. 0 makes every gill glow evenly in `fungusColour`. |
| `ambient.fungusBreathingSpeed` | 0.6 | 0–5 | How quickly the fungus glow brightens and dims, in radians per second. Each cluster breathes out of step with the others. 0 holds it steady. |
| `ambient.fungusBreathingDepth` | 0.15 | 0–1 | How far the glow dims at the low point of each breath, as a share of its brightness. The real glow barely changes, so it is kept small. 0 holds it steady. |
| `ambient.fungusPoolRadius` ⟳ | 0.5 | 0–2 | Radius in metres of the faint pool of light each cluster casts on the litter and the bark behind it. |
| `ambient.fungusPoolIntensity` | 0.01 | 0–0.1 | Brightness of that pool of light. It is additive and lies on dark litter, so a little goes a long way. 0 turns it off. |
| `ambient.flyerIntervalMin` / `flyerIntervalMax` | 20 / 55 | 2–300 / 2–600 | Seconds between flights of flying foxes crossing near the moon. |
| `ambient.flyerDuration` | 7 | 1–30 | Seconds each flying fox takes to cross. |
| `ambient.flyerSize` | 2.4 | 0.2–10 | Wingspan, in metres at the flying fox's distance. |
| `ambient.flyerFlapSpeed` | 9 | 0–30 | How quickly the flat silhouettes flap, in radians per second, while the flying fox model is still loading. The model flaps with its own animation. |
| `ambient.flyerCountMin` / `flyerCountMax` | 1 / 8 | 1–40 / 1–40 | How many flying foxes cross together. Each flight picks a number in this range; set both to 40 for a full cauldron. |
| `ambient.flyerScatter` | 10 | 0–40 | How far, in metres, the group spreads above, below, nearer and further than the leader. |
| `ambient.flyerStagger` | 3 | 0–15 | The longest a flying fox trails behind the leader, in seconds. 0 makes the group cross side by side. |

## Music

The music player is part of the site rather than the forest, so its settings live in their own file, `src/music/music.json`, validated by `src/music/musicSettings.ts`. They are not part of the configuration layers and cannot be changed with `?config=`. Durations are in seconds, like the forest's.

| Setting | Default | Range | Description |
|---|---|---|---|
| `defaultVolume` | 0.6 | 0–1 | Volume for a first visit. After that the visitor's own volume is remembered. |
| `fadeIn` | 2.5 | 0–10 | Seconds to fade a track in when it starts: when the music is turned on, another tune is chosen, or a found tune follows one that ended. |
| `fadeOut` | 1.2 | 0–10 | Seconds to fade out before pausing, when the visitor turns the music off or switches to a Spotify track. Hiding the tab does neither: the music keeps playing, as a Spotify track does. |
| `volumeRamp` | 0.15 | 0–2 | Seconds to move to a new volume from the slider, which avoids clicks. |
| `discChangeDuration` | 3.6 | 2.5–10 | Seconds that the record player that pops up after playing a gramophone's tune stays. It fades out over the last moments of this time. The record swap inside it is timed from `--duration-slow` and takes about 1.7 s, so the minimum keeps the new record in view for a moment before the fade. |
| `spotifyEmbedHeight` | 80 | 80–352 | Height in pixels of the Spotify player. 80 is Spotify's compact layout. |
| `bandcampEmbedHeight` | 42 | 42–120 | Height in pixels of the Bandcamp player. 42 is Bandcamp's small layout, which the player's URL asks for. |
| `spotifyLoadTimeout` | 15 | 1–60 | Seconds to wait for Spotify's player script to announce itself before treating it as failed. After a failure, the next press of play loads it again. |
| `spotifyStartTimeout` | 12 | 3–60 | Seconds that Spotify's player may take to start playing once its script has loaded, counted from when the music is turned on. If it has not reported playing by then, perhaps because the browser refused a start without a press or the track is not available in the listener's region, the music is shown as off. A track that a Bandcamp player beside it can still play keeps the music on. |
| `keyboardSettle` | 0.5 | 0–1 | Seconds that a track chosen with the arrow keys in the track list must stay chosen before it starts, so arrowing through the list does not start every track on the way. A click, a tap or the space bar on another track starts it at once, but on the track already waiting it waits out the delay. Safari lets sound start from a timer only within one second of the key press, so the delay cannot be longer. |
| `bandcampFocusPause` | 1 | 0–5 | Seconds that keyboard focus must stay on the Bandcamp player before Spotify pauses for it. The site cannot see a key pressed inside the player, so it pauses Spotify in case the visitor starts the track there, and leaves the music shown as on. Focus that tabs past the player, or moves into another frame, within this time changes nothing. |
| `bandcampTabWindow` | 0.5 | 0–2 | Seconds after a Tab press within which focus moving to the Bandcamp player counts as arriving by keyboard rather than by a press. Keyboard focus only pauses Spotify after `bandcampFocusPause`, while a press hands the music over to Bandcamp at once. |
| `playerCollapseDelay` | 8 | 1–30 | Seconds after Spotify starts playing before a phone-sized screen hides the Bandcamp player and the preview note beside it. A plus button brings them back. |
| `touchTooltipLinger` | 3 | 0–10 | Seconds that a corner button's tooltip stays after a tap on a touch screen, which has no hover. This covers the play, track list, Bandcamp player and Feck Off AI mode buttons, and the button beside them that switches between the light and dark themes. The tooltip appears as soon as a finger touches the button, and staying afterwards gives time to read what the tap did. |

## Interface

| Setting | Default | Range | Description |
|---|---|---|---|
| `ui.hintDismissDistance` | 3 | 0–100 | Metres of travel before the "move · pause · explore" hint fades. Clicking or pressing a key also dismisses it. |
| `ui.loadingSettleFrames` | 3 | 1–60 | Frames the forest draws with every model and texture loaded, and every later model drawn once to compile its shaders, before the loading screen lifts. The first frames after textures arrive compile new shaders, so this keeps that stutter hidden. |
| `ui.loadingMaxWait` ↻ | 45 | 0–300 | Seconds before the loading screen lifts even if downloads are still running, counting only time the page is visible. Until then, a discovery whose model is still missing is not placed. |
| `ui.discoveryCardSeconds` | 5 | 1–15 | Seconds the card naming a revealed discovery stays on screen after the torch's beam leaves it, fade included. The card does not count down while the beam is on the discovery. A later reveal replaces the card at once. |
| `ui.storyCardSeconds` | 20 | 1–120 | Seconds a bus shelter scene's card stays on screen, in place of `discoveryCardSeconds`. It holds the start of the scene's story and a link to the rest, so it needs longer to read. It does not count down while the pointer or keyboard focus is in it, and its close button takes it away at once. |
| `ui.cardsStay` | false | true/false | Every discovery card stays until the visitor closes it, with its close button or Escape, or a later card replaces it, rather than fading after `discoveryCardSeconds`. Screen readers can then reach the card as well as hearing it. Set from the Comfort panel. |

## Presets

Quality and reduced-motion presets live in `src/experience/config/presets.json`. Each only lists what it changes, and it overrides the defaults.

The quality level (low, medium or high) is chosen automatically from the device, and `?quality=` forces it. It says which preset is applied rather than being a setting, so `?config` cannot set it and the tuning panel does not list it. With `?debug` it is shown under the frame-rate monitor.

The defaults in `experience.json` are the high quality level, so the high preset is empty. The low and medium presets list only the settings that differ from the defaults, and a test fails if a quality preset restates a default. To change high quality, change the default.

| Setting | Low | Medium | High |
|---|---|---|---|
| `quality.pixelRatioMax` | 1 | 1.5 | 2 (default) |
| `quality.renderScale` | 0.7 | 0.8 | 1 (default) |
| `quality.textureSize` | 512 | 1024 (default) | 1024 (default) |
| `particles.count` | 900 | 1800 | 3000 (default) |
| `discoveries.moths.count` | 150 | 300 | 480 (default) |
| `discoveries.airman.emberRate` | 15 | 25 | 40 (default) |
| `terrain.gridResolution` | 72 | 96 | 120 (default) |
| `grass.perChunk` | 70 | 120 | 170 (default) |
| `mushrooms.perGroupMin` / `perGroupMax` | 1 / 6 | 2 / 12 (default) | 2 / 12 (default) |
| `plants.bracken.shown` | 0.43 | 0.71 | 1 (default) |
| `plants.bracken.frondsShown` | 4 | 7 (default) | 7 (default) |
| `plants.kangarooGrass.shown` | 0.39 | 0.67 | 1 (default) |
| `plants.lomandra.shown` | 0.5 | 0.75 | 1 (default) |
| `plants.everlasting.shown` | 0.38 | 0.63 | 1 (default) |
| `plants.flaxLily.shown` | 0.4 | 0.8 | 1 (default) |
| `plants.teaTree.shown` | 0.33 | 0.67 | 1 (default) |
| `plants.silverWattle.shown` | 0.5 | 1 (default) | 1 (default) |
| `plants.coralPea.shown` | 0.5 | 0.5 | 1 (default) |
| `plants.sheOak.shown` | 0.5 | 0.8 | 1 (default) |
| `trees.canopyClusters` | 5 | 9 (default) | 9 (default) |
| `trail.maxPoints` | 64 | 120 (default) | 120 (default) |
| `backdrop.starCount` | 700 | 1600 (default) | 1600 (default) |
| `postprocessing.bloomEnabled` | false | true (default) | true (default) |

`quality.textureSize` follows the quality level chosen at the start and stays fixed for the visit, because the adaptive monitor's steps never reload textures. A restart, such as the one a change to reduced motion causes, keeps the loaded textures even after a quality step. Only a developer override of `quality.textureSize` loads them again at the new size, and the models stay loaded even then. The resolved value always reports the loaded size, so after a quality step it keeps the size the visit started with rather than the new level's, and the tuning panel shows that size too.

On a GTX 1650 at 2560×1440, `renderScale` is what makes medium cheaper than high: medium takes about 9 ms of GPU time per frame against high's 12 ms, and low about 4 ms. Without it, medium and high cost the same on a screen at 100% scaling.

A quality step, whether from detection or the adaptive monitor, is built to cost no more than an ordinary frame. Buffers sized by these settings keep the largest size used so far and draw only the current count, so lowering a value never rebuilds them; raising it above that size rebuilds once. Chunks already on show are rebuilt with the new densities one at a time, a new ground resolution is prepared over `terrain.recentreFrames` frames, and both the bloom and the plain render path are compiled behind the loading screen, so switching bloom compiles nothing.

The **reduced-motion** preset applies when the visitor chooses Reduced motion in the Comfort settings, or leaves it at "Follow my system" and their system asks for less motion:

- `accessibility.motionScale` 0.35;
- no camera sway, parallax 0.1 and a top speed of 3.5 m/s;
- a camera that turns towards a discovery you point at a third as quickly (`travel.approachTurnRate` 0.5). It still turns as far, so a discovery near the edge of the screen still comes back into view;
- calmer particles (`flowSpeed` 0.05, `drift` 0.03, `velocityCoupling` 0.15);
- a shorter trail (`lifetime` 0.9, `maxPoints` 60);
- less spark wander (0.015) and no twinkling at the centre of the trail;
- a slower, gentler pulse (`speed` 5, `pushStrength` 2);
- rarer flying foxes (every 60 to 150 seconds), at most three at a time;
- no camera roll on berms and no jumps;
- a beam that turns a third as quickly (`light.turnRate` 1) and a glow that does not flicker;
- a shadow passenger that shuffles along the bench once rather than in steps (`discoveries.shadow.shuffleSteps` 1).
- a smaller swarm of Bogong moths (150) that flies more slowly round a wider circle, flaps more slowly and keeps at least 1.4 m from the camera, which is beyond the spark (`discoveries.moths` `count` 150, `circleRadius` 0.8, `circleSpeed` 0.7, `flapRate` 6, `leaveSpeed` 2, `cameraClearance` 1.4).
- a burning airman who runs at half the speed, which the motion scale slows further to about 0.5 m/s, shedding fewer embers that sink more slowly (`discoveries.airman` `runSpeed` 1.5, `emberRate` 12, `emberFall` 0.1).
- a Yowie that stays seated and only lifts its head and raises its hand towards the spark, with a shorter dark and no shake or sway (`discoveries.yowie` `lunge` false, `darkTime` 0.6, `shake` 0, `sway` 0). The eyes still close, and still open blurred. Under the motion scale of 0.35 the light still fades out and back slowly, and the dark lasts about 1.7 seconds.

If the visitor turns reduced motion on or off during a visit, a preset value that the forest builds only once, such as the jump chance, applies by building a new forest with the same seed, as the tuning panel's ↻ settings do.
