# How the Light and Discoveries Work

This guide explains how the spark, its light and the discoveries fit together, and why each part works the way it does. The [Settings Guide](SETTINGS.md) gives every number; this guide gives the shape of the system. Numbers below are the defaults.

## The pieces

| Piece | What it is | Where it lives |
|---|---|---|
| **Camera** | The visitor's viewpoint, riding along the trail. | `simulation/CameraRig.ts` |
| **Spark** | The small glowing point the visitor steers. It is an object in the world, a few metres in front of the camera. | `simulation/SparkMotion.ts` |
| **Torch** | The spark's light: a small glow round the spark and a beam thrown from it towards the pointer. | `simulation/SparkLight.ts`, with the shape in `simulation/LightShape.ts` |
| **Discovery** | One animal, person or object placed in the dark for the torch to find. Only one exists at a time. | `simulation/DiscoveryDirector.ts` decides; `discoveries/DiscoveryStage.ts` draws |

### The spark and its torch

The **spark** is where the visitor is pointing. It sits on the line from the camera through the pointer, at a depth that depends on speed: 2 m in front of the camera while travelling (`spark.distance`), easing back to 1 m when the visitor stops (`spark.stillDistance`). It comes back at rest so that it, and whatever it lights, is nearer and easier to see.

The **torch** shines from the spark itself. It has two parts:

- **The glow** is a soft ball of light round the spark, so its surroundings are never black. Its radius grows the longer the visitor is still: 2 m while moving, 3 m after a short pause (0.5 s), 4.5 m after a medium pause (1.5 s) and 6.5 m after a long pause (3 s). It is at full strength within 55% of its radius and fades to nothing at the edge.
- **The beam** is a cone thrown from the spark along the line from the camera through the spark, which is towards the pointer. Until the visitor first moves the pointer it points down the trail. It is tipped down to pass 0.5 m above the ground 15 m ahead. While moving it is 30° wide and reaches 40 m. Pausing widens it to 40°, 55° and then 70° and shortens it to 20, 18 and then 16 m, like a zoom torch turned from spot to flood. It is at full strength within 4 m of the spark and then fades like a real torch: twice as far is a quarter as bright.

Both grow smoothly towards each target and shrink faster when the visitor moves again. While the visitor backs up, the torch holds its shape. It resumes as soon as the brake stops driving them backwards, so a pause after backing up spreads the light like any other pause.

A top-down view while moving, with the camera at the bottom looking up:

```
            \                    /
             \      beam        /       30° wide, reaching 40 m
              \                /
               \              /
                \            /
                 \  ·  ·  · /
                 ·\        /·          glow, 2 m round the spark
                 · \   *  / ·          * spark, 2 m in front of the camera
                 ·  ·  ▲  · ·          ▲ camera, at the edge of the glow
```

The gameplay and the drawing use the same torch, at the same brightness. `torchBrightness` in `discoveries/reach.ts` gives how brightly it lights a point: the glow, softened towards its edge, plus the beam, each at its own intensity. `materials/sparkLight.ts` shades every surface with the same sum (`sparkShading`, through `ShapedLightNode`).

The rules look at seven points on an animal's body: the middle, high and low within it, and out to each side. Each species' body is measured from its model when the model loads, and until then the middle alone is used. Two questions are asked of those points:

| Question | Points | Why |
|---|---|---|
| Have its eyes gone out? | The brightest (`torchOnBody`) | Once any part of the animal shows, a glint would only look like a lamp. A bird lit from below loses its glint even while its head is in shadow. |
| Has it been found? | The dimmest (`torchOnWholeBody`) | It counts as found only once all of it is lit, so it is never announced half in the dark. |

Each material takes a share of the torch (`torchShare`), and the rules leave it out. The share only evens out how bright each surface looks: an upright trunk or an animal facing the torch square on would otherwise glare beside the ground, which meets it at a slant. Leaving it out keeps the rule the same for every species.

## Moving and pausing

`MovementStateMachine` decides whether the visitor is moving or pausing from how strongly travel is guided. For a visitor steering with the pointer that is the **track factor**: 1 while the pointer is over the trail ahead, 0 when it points away, and capped while they point at a discovery. The ride and the drag forward guide travel in its place. At 0.35 or above the visitor is moving. At 0.15 or below a pause clock runs and steps through short, medium and long pause. Everything else follows from this state: travel speed, the spark's depth, the torch's shape and whether a discovery may appear.

## Two ways a discovery appears

### 1. Pause discoveries: the original mechanic

The brief made pausing the core of the experience: "pausing makes the light expand and can reveal wildlife". A pause discovery is the reward for stopping. Without it, stopping would only ever show more forest.

**When.** When a pause begins, the director rolls once against `discoveries.revealProbability` (80%), so some pauses reveal only forest, as the brief asks. It also needs nothing else on show, at least `minimumInterval` (2.5 s) since the last one, and the pointer to have moved at least once. A travel cue that the pause cannot reveal leaves as the pause begins, so it does not count as on show (see [travel cues](#2-travel-cues-a-later-addition)). If the roll succeeds, it tries to place a discovery four times a second until the beam has nearly finished widening, because while the camera coasts to a stop there may briefly be nowhere suitable.

**What.** A species is picked by weight, with recent species and species in their cooldown made rarer or skipped (`discoveries/selection.ts`), so nothing repeats immediately and rare things stay rare. The most recent species comes back only when nothing else may appear, and even then it waits out its cooldown and the bus shelters' rules.

**Where.** The species is placed on a spot that the forest generator prepared (on the ground, at a tree's foot, on a trunk, on a branch, in a clearing, or at the hub of a web; `definitions.ts` says which suit each species). The spot must be:

- in view, away from the screen's edges;
- at a depth from the camera that suits the species (foreground, midground or background);
- clear of trunks, rocks and timbers for the species' size;
- in the **torch band**: dark now, but lit brightly once the pause has gone on.

The torch band asks the same question of three torches (`placement.ts`, `withinTorchBand`):

| Torch | Rule | Why |
|---|---|---|
| The torch now | Under a third of `light.eyeshineBrightness` on the body | The discovery starts in darkness, with its eyes glinting, so the visitor sees it emerge rather than appear. |
| The torch settled after a long pause | At least 1.25 × the brightness that finds the species (see **Revealed** below) on every part of the body | **Simply waiting reveals it.** No steering is needed. |
| The torch settled in the pause before the species' `minimumPause` | Under `light.eyeshineBrightness` | A species with a longer minimum pause only shows after a longer wait. |

`SparkLight.settle` predicts a settled torch from where the spark will be once the camera has coasted to a stop (`SparkMotion.resting`), with the beam on the heading from the camera's resting point to the spark's. The glow alone never reaches 1.25 times the reveal brightness, so in practice a pause discovery waits just beside the moving beam, where the beam widening to 70° will reach it. Over 80 seeds at the default of 2, with each species' measured body, 77 pauses placed one and 76 of them were found within 10 s, half of them within about 4 s of pausing.

**Webs.** The garden orb-weaver rests at the hub of a web that hangs below a dead stub, tied to the stub and its trunk. A web cannot turn to face the visitor without pulling its threads off the wood, so the stubs are turned for it instead. Every stub points square to the view from 8 m back along the trail (`perchSightBack` in `treeSpots.ts`), give or take about 14°, so a visitor coming along the trail sees its web nearly face on and a bird on it side-on. Its tip keeps 1.2 m from the trail. A web still has rules of its own (`webInSight`). They use the camera's resting point (`SparkMotion.restingView`), because the camera may coast for several metres after a pause begins. From there:

- the visitor must be on the side the web faces, no more than `discoveries.web.viewAngle` from straight in front of it;
- the web must be between `nearDistance` and `farDistance` away;
- no trunk or stub may hide the spider, which is too small to show around one. Thin branches and leaves do not count.

The room check covers the whole web rather than the species' footprint. Every other trunk, branch, stub and its twigs, rock, stump and trail feature must be clear of it (`webStandsClear`). The light rules still measure only the spider's body, so it counts as found once the spider itself is lit, not when only a corner of the web is. These rules are strict. Over 192 simulated pauses in four resting directions, 37 (19%) placed a spider, and 33 of those were found within 6 s of pausing. A frogmouth was placed in 124 (65%). The spider's `weight` is raised to make up for part of the difference. Turning the stubs to face the visitor later doubled how often it is found.

**Bus shelters.** A shelter stands on a site found beside the trail when its chunk was generated, and its scenes play inside it, so it has rules of its own. The visitor must come to rest within `discoveries.busShelter.viewAngle` of straight out from the site towards the trail, between `nearDistance` and `farDistance` away, with no trunk or stub hiding the bench (`shelterInSight`). The whole shelter must keep clear of everything in the active chunks (`shelterStandsClear`). Its opening is turned to face the resting point as it is placed. The light rules measure the inside around the bench rather than the wall, and the torch passes through walls in the shaders, so a shelter's scene starts only once the torch has lit the inside from in front of the opening for the type's `findTime`. It counts as found, and its card appears, when the scene starts to play a moment later. The burning airman's scene also needs a route for him to run, and goes on waiting while there is none. Shelters hold several scenes, each its own discovery type. They are meant as a rare surprise, so `weighDiscoveries` holds every shelter back until the visitor has found `busShelter.notBefore` discoveries, and for `busShelter.gap` finds after each shelter found. Both count finds from earlier visits through the saved tally, which also keeps how many finds there had been when the last shelter was found. The first is always the shadow passenger, whose story introduces the shelters, and after that a scene the visitor has already seen waits until they have seen them all. After any shelter is shown, every shelter type also waits out `discoveries.busShelter.cooldown`, so one passed without being found is not followed straight away by another. A shelter can stand in only a few pauses, which limits it more than its weight does, and visitors seldom stop without eyes to stop for. So once they have gone `busShelter.overdue` finds without a shelter, `placeShelterAhead` puts one ahead as they travel, at a site they will be able to see into, facing the spot to see it from (`shelterViewpoint`). The beam would otherwise point past it down the trail, so within `busShelter.torchDistance` the torch turns to it (`drawsTorch`), and on a narrow screen the view turns after the torch. The torch is the visitor's again once they have passed the shelter, or have stopped and found it. Its scene can start while the visitor is still moving, apart from the Yowie's. The shelter stays until they have passed it, and longer if its moths or its airman are still out (`holdsSlot`), so a visitor who never stops still sees the scene through. `ShelterSceneRunner` runs the scenes. `DiscoveryDirector` asks it whether a scene could start, keeps the only discovery slot or holds travel, and decides for itself when a shelter counts as found.

**Plants in front.** A discovery is never placed behind a native plant. The last rule, `notBehindPlants`, looks from everywhere on the trail ahead that the visitor could stop or glide to. It checks the whole body, or the whole web, against every part of every plant in the active chunks. It counts plants that the quality level does not draw, so a change of level never puts one in front of a discovery. Plants already keep out of every spot. A tent is seen from much further off, so plants also keep out of the view of every clearing that could hold one. Otherwise almost every tent would be ruled out.

**Narrow screens.** On a phone held upright the screen is only about 27° wide, so the moving beam already lights everything in view, and the ring beside it lies off the sides of the screen. Placing only on screen found a spot at 17 of 60 pauses, and only tree animals above the beam and self-lit tents. So a pause discovery is placed as if the screen were at least `discoveries.placementAspect` (1, a square) wide, and once it is revealed off the side of the screen (beyond `travel.approachViewEdge`) the camera turns towards it, by the same turn that pointing at a discovery uses. The turn lasts until the discovery is dismissed or leaves. With this, 58 of 60 pauses on an upright phone revealed a discovery, of 14 kinds, and every one was on screen 3 s later, after a turn of at most 17°. Travel cues are still placed on the screen itself, because the visitor must see their eyes glint. Wide screens are unchanged.

**Revealed.** The discovery counts as found once the visitor has attended to it, by stopping or by pointing at it, and the torch lights every part of its body brightly enough to find it. That brightness is `light.eyeshineBrightness` (2) times the species' `findBrightness`, which is 1 for every species except the garden orb-weaver. Its eyes go out earlier, as soon as any part reaches that brightness, so the visitor sees it emerge and then it counts as found. The garden orb-weaver is small and dark, so its `findBrightness` is 2. The light must also stay on it for a second (`findTime`), so a beam sweeping past does not find it.

Being found shows the discovery card, announces it to screen readers, adds it to the tally, sends the `discovery-revealed` statistic and, for the gramophone, unlocks a tune. All of these wait until the discovery is well on screen, for up to `discoveries.announceWait` (2 s). On a narrow screen, a discovery can be found off to the side, and the view turns towards it only once it is found. Without the wait, its card would appear before the visitor could see it. The tent lights itself, so the torch plays no part: it counts once it has stayed within the width of the screen for `discoveries.selfLitDwell` (1.5 s). It is placed on screen, so this normally takes just that long, but turning away resets the time, and on a narrow screen the camera first turns towards it.

**Leaving.** Once the visitor has travelled continuously for 1.5 s (`departGrace`), the discovery starts to leave. It is removed when it passes behind the camera, or once it is more than 7 m beyond the glow's edge (`departDistance`) and the torch no longer lights it at all. It never vanishes in the beam. The grace period stops a small nudge of the pointer from removing it. A discovery that started to leave while still ahead, such as a revealed cue the visitor carries on towards, stays after all if the visitor stops while the torch still lights it. One with a light of its own stays if the visitor stops at any point before it has gone. Otherwise it could no longer be pointed at, a gramophone would stop offering its tune, and the pause could place nothing while it held the slot.

### 2. Travel cues: a later addition

Cues give the visitor a reason to stop. While travelling, each metre rolls a 10% chance (`cueProbability`) to place a discovery ahead, where only its eyes glint in the beam (or a hiker's or biker's lamp shows). It is placed 15 to 30 m from the spark (`light.cueNearDistance` and `cueFarDistance`), never inside the glow, and within 90% of the beam's moving reach, beyond which eyes do not catch it. Placement prefers spots that appear away from the trail on screen. Rolling per metre rather than per second means travelling faster does not bring more cues. Over 40 seeds no attempt to place a cue failed.

Stopping for a cue or pointing at it notices it. A noticed cue is revealed by the same rule as a pause discovery: once the torch lights every part of its body brightly enough to find it, which is `light.eyeshineBrightness` for every species that can be a cue. Pointing at a cue swings the beam onto it and glides the traveller towards it. The beam grows dimmer with distance, and after a pause it lights a whole body that brightly out to about 12 m, so a cue further off is found once the glide has brought it within that reach. Over 40 seeds, half the cues pointed at were found within about 1.5 s, nine in ten within about 4 s, and one had not been found after 15 s. `travel.approachSpeed` and `approachSlowDistance` set how quickly the glide closes the distance. A cue the visitor ignores is removed once it passes behind the camera or beyond the 40 m its eyes catch the light from. Cues draw from their own random stream, so a cue never changes which discovery a later pause brings.

A cue the visitor stops for is kept only if stopping can reveal it. When a pause begins, the director asks whether the torch settled in a short, medium or long pause, at the spark's resting point and on its resting heading (`SparkLight.settle`), would light every part of the cue's body at `light.eyeshineBrightness`, which is the rule that reveals it. All three are asked because the beam reaches further as it narrows: on its axis it lights a whole body that brightly out to about 15 m in a short pause and about 13 m in a long one. If any of them would, the cue stays and the beam reveals it. If it would not, because the cue is too far off or the beam points away from it, the cue starts to leave, so the pause can roll for a pause discovery of its own. A cue the visitor is pointing at stays, because the glide may still bring it within reach. So does a cue the torch still shows, lighting some part of its body at least a third as brightly as `light.eyeshineBrightness`, which is where its eyes begin to fade. The moving beam reaches much further than any pause beam, so a cue it lights from beyond the pause's reach would otherwise vanish while the visitor was looking at it. The question is asked again on every frame of the pause, so such a cue leaves once the beam has shortened and the dark has closed over it, or once the visitor stops pointing at it. A cue that leaves unrevealed was never found, so it does not count towards `minimumInterval`; otherwise a cue placed shortly before the pause would still stop the roll. A bus shelter placed ahead never leaves this way, because it is too large to fade from view, so it stays to be passed. A cue's eyes would otherwise vanish at once, since they glint at full strength anywhere within about 28 m, so they fade out over `discoveries.cueFadeTime` (1 s) and the cue is then removed, once the torch no longer shows it. The pause rolls as the fade begins, and its discovery is placed once the cue has gone.

Without this rule, a noticed cue that the light could not reach held the only discovery slot until the visitor passed it. Over 20 seeds of eight rounds of travelling for 3 s and stopping for 6 s, with the defaults, 91 of 160 pauses revealed nothing and 38 revealed a pause discovery. With it, 33 revealed nothing and 98 revealed a pause discovery.

### The phases of a discovery

`DiscoveryDirector` holds where the discovery on show is in its life as one `DiscoveryPhase`, so no rule can combine states that never occur.

| Phase | Meaning | Next |
|---|---|---|
| `Unnoticed` | A cue, or a bus shelter placed ahead, that the visitor has not stopped for or pointed at. | `Noticed`, `Revealed` for a shelter found on the move, or removed once passed |
| `Noticed` | The same, once the visitor has stopped for it or pointed at it. | `Revealed`, `Vanishing`, `Fading`, or removed once passed |
| `Hidden` | A pause discovery in the dark. | `Revealed`, `Vanishing` or `LeavingUnrevealed` |
| `Revealed` | Found by the torch. | `Leaving` after `departGrace` of travel |
| `Leaving` | Revealed, and going once the dark closes over it. | `Revealed` again if the visitor stops while it is lit |
| `LeavingUnrevealed` | A pause discovery the visitor moved on from before it was found. | Removed once the dark closes over it |
| `Fading` | A cue that stopping could not reveal. | Removed once its eyes have faded and the torch no longer shows it |
| `Vanishing` | The Yowie, lunging at the spark, in place of being revealed. | Removed, and found, once the light it puts out is fully dark |

The Yowie is the one discovery that takes the light away. `ShelterSceneRunner` owns a smother (`simulation/smother.ts`), a short timeline that closes, holds dark and returns, because it has to outlive the discovery it removes. `SparkLight` scales its glow and beam by it, and the spark, its trail, the ground's contours and the dust by the light that is left (`SparkLight.lit`, `SparkField.lit`), so every material and every rule for finding things agrees that it is dark. The same timeline also drives the visitor's own eyes (`simulation/faint.ts`): the view shakes and the eyes close as the light goes out, the screen is black through the dark, and the visitor comes round blurred and swaying. The camera takes the shake and sway on top of the rig's aim, and the bloom pipeline draws the eyelids, dimming, blur and ghost image. Nothing is placed, cued or rolled for until the visitor has fully come round, travel is held from the lunge until they start to, and the card is announced once they have.

## A species waits for every variant

The director places a species only once every variant of its model has loaded and been drawn once to compile its shaders (`DiscoveryStage`, which tells the director through `setLoaded`). A failed download is tried again twice, after 2 and then 4 seconds (`downloads.retries` and `retryDelay`), to ride out a short drop in the connection. If one variant still fails, such as the female hiker, the species is not placed until the forest restarts or the page is reloaded, although its other variants are fine. The asset library warns in the console once a model has failed every attempt, so the gap is visible during development.

This is a deliberate choice, for two reasons:

- The light rules measure one body per species, combined from every variant (the lowest bottom, the highest top and the narrowest side), so the points they test stay on the body whichever variant is shown. A species placed before every variant was measured could be revealed by a body it does not have.
- The variant is picked from the placement's seed (`discoveryVariantFor`). Skipping a missing variant would need the director to know which variants are available, and would change which variant a seed gives.

## How a discovery looks before it is found

- **Eyeshine** (`discoveries/reach.ts`): eyes glint in the dark and fade with distance between 28 and 40 m from the spark (`eyeshineFadeStart` of the beam's moving reach). They fade out as the torch lights the body, from a third of the brightness that finds the species to all of it, so they are gone once the animal itself shows. An animal's eyes can be smaller than usual, and need not blink. The garden orb-weaver's are tiny, and never blink because spiders have no eyelids. It is still never a travel cue, because a web needs a clear view from where the visitor will stop. The glint is how the visitor spots something in the dark.
- **Idle motion**: a model animates once the torch on its body reaches a third of the brightness that finds the species, where its eyes begin to fade, or while the visitor attends to it, so nothing moves in total darkness. Clips and coded idles both run on the model's own clock, which advances only while it animates and at the pace of `accessibility.motionScale`. Under reduced motion they slow down and keep their full size, and a pose held in the dark resumes from where it stopped.
- **The snake's threat display**: the red-bellied black snake rises and turns its head towards the spark as the spark comes within 10 m of it, and is fully reared at 6 m (`light.threatDistance` and `threatFullDistance`). The beam shows it from much further off, so it lies still while the visitor sees it and rears as they approach. It flicks its tongue once it is roused. [Threat displays](#threat-displays) explains how.
- **Outline**: the torch draws a pale rim on a discovery's edges, so dark animals read clearly.

## The discovery card

When a discovery is found, a card above the footer says "You have found a koala", shows the discovery's icon, and adds one note picked at random from that discovery's list. Wildlife notes are facts, about the ACT where possible. The mountain bike, mountain biker, hiker and tent instead describe a place in the ACT to ride, walk or camp. The notes live in `src/content/discoveryNotes.json`, so they can be edited without touching code; the tests require at least ten per discovery, each no longer than 90 characters. The same note never comes up twice in a row for one discovery. A few notes for each animal are written as `{ "text": "…", "forestLife": true }` instead of a plain string. Those are also shown under "Did you know?" on that animal's entry on the Forest Life page, which names its discovery type. Mark two or three for each animal and leave the rest plain, so most stay a reward for finding the animal in the forest; the tests hold each animal to that.

A bus shelter scene's card is different. It holds the start of the scene's story, up to 300 characters, and a link that opens the rest in a new tab, so the forest keeps going. It stays for `ui.storyCardSeconds`, and while the pointer or focus is in it, and has a close button. Because it holds controls, it is not hidden from assistive technology as the other cards are. The stories live in `src/content/shelterStories.ts`, with their sources. They are shown on the bus shelter stories page (`/bus-shelter-stories`), which opens with the shelters' own history and then tells every story. The stories of the scenes the visitor has found are open, and the rest are folded away behind a summary that warns of the surprise, so search engines can read them without spoiling them for a visitor. The page is linked from the card and from the about page, and is listed for search engines.

The card stays while the torch's beam is on the discovery, meaning the beam alone lights some part of its body at `light.eyeshineBrightness` or more. The glow does not count, because it surrounds the spark wherever the visitor points. Once the beam leaves, or if it was never on the discovery, the card stays for a further `ui.discoveryCardSeconds`, so a visitor who looks away part way through a note still has time to finish it. If the beam returns during that time, the card is held again. A later reveal replaces the card at once rather than queueing behind it, since a queued card would name something the visitor has already passed. The screen reader hears the discovery's sentence followed by the same note, so the card itself is hidden from assistive technology.

A gramophone gets no card, because its "New tune found" card does that job. The tune cards ask the visitor to act and take the same place on screen, so a tune card removes a discovery card that is still showing, and while either tune card is showing, a reveal is announced and tallied but shows no card.

## Threat displays

The red-bellied black snake is the one discovery with a threat display. As the spark comes close, it lifts its neck and head about ten centimetres off the ground, turns to face the spark and flicks its tongue. When the spark moves away, it lowers itself slowly back to the ground. This copies the real animal, which does not rear up tall like a cobra. It raises its forebody a little and faces the threat, which is what the spark is to it.

### How roused the snake is

A single level, from 0 at rest to 1 fully raised, drives the whole display.

- **The target.** `DiscoveryStage` works out the target each frame from the spark's distance to the snake, measured as [every distance rule](#what-each-rule-measures-from) is. It is 0 beyond 10 m (`light.threatDistance`) and rises smoothly to 1 at 6 m (`light.threatFullDistance`). It depends only on distance, so it changes smoothly and needs no hysteresis: a spark hovering at the edge holds the snake part way up rather than making it flicker.
- **Following the target.** The level rises towards its target at `discoveries.threatRise` and falls at the slower `threatSettle`, so the snake reacts quickly and calms down gradually (`discoveries/models/threatMotion.ts`). Its time runs at `accessibility.motionScale`, as animation clips do, so under reduced motion the snake rises slowly, and at 0 it stays still.
- **Unseen.** The level keeps moving while the model is not animating. The pose is written while the model animates, as every other model's is, and also while the snake is still roused. So it is at its true height when the light reaches it, and it lowers itself unseen once the spark has gone.
- **Reuse.** Models are pooled, so the level is reset to 0 each time the snake is placed, and the model is posed from rest on its next frame. Without this a snake could appear already raised.

### The pose

`ThreatPose` adds the display to the bones of the front chain, which runs from the spine rig's anchor, about a third of the way back from the snout, to the head. Each bone's share of the lift and the turn is in `discoveries/models/threatSpecs.ts`, because the shares describe this model's shape rather than a feel to tune.

- **Lift.** Each listed bone is pitched about the horizontal axis across its own direction, by its share of the level times `threatLift`. The bones near the anchor bend upwards and the neck bones bend back down by about as much, which keeps the head low.
- **Turn.** The spark's bearing from the head is measured in the upright model's frame, from the way the head points at rest, and limited to `threatTurn` either way. It is scaled by the level, so the snake turns only as it rises, and it follows its target at `threatTurnRate`, so the head tracks a moving spark smoothly. The neck bones share the turn, more of it nearer the head. Each bone turns about the true vertical, found every frame once the bones above it are posed. A fixed axis found at rest would tilt with the raised body, and the head would rise further as it turned.
- **The head.** The head's pose is read before the lift and turn are added, and put back afterwards, turned by the whole of the turn. So the head stays level and looking forward however the neck curves. The neck curves as it lies, so the lifts are about different axes and would not cancel out on their own.
- **Mirrored models.** Everything is worked out from the bones' local rotations in the upright model's own frame, rather than from world rotations, so a mirrored snake turns the same way as one that is not.

### Layering with the idle motion

The idle motion still plays under the display. Each frame the model puts every bone that code moves back to its rest pose once (`RestPose`), and then the animation clip, the idle and the threat display each add their own movement, so nothing accumulates from frame to frame. The order matters. The threat display reads the head's pose to hold it level, so it runs after the clip and the idle; if the idle ran afterwards, it would tip the head again. `GltfDiscoveryModel.update` runs them in that order.

### The tongue

Once the level passes `tongueFrom`, the tongue flicks in bursts: `tongueFlicks` quick flicks of `tongueFlickTime` seconds each, with a new burst every `tongueInterval` seconds. The bursts are timed from the moment the snake is roused enough, so the first flick starts from the mouth. The tongue runs on motion time, so it slows under reduced motion.

The tongue is a small forked mesh built in code (`discoveries/models/Tongue.ts`) and hung from the head bone, so it follows the head. It leaves the mouth at a point measured once from the model and kept with the snake's lift and turn shares. It points straight ahead with a slight dip, whatever the tilt of the head bone, and its forks curve back up, as in photographs of the snake. It is black, outlined as lightly as the body, and drawn a little thicker than a real tongue so that it reads at the distance the snake is seen from. It is hidden at rest, so it is shown for the frame that warms the model, which compiles it before its first flick is in view.

To watch the display without finding a snake, load `?preview=redBellyBlackSnake&threat`. It holds the snake fully roused and circles a point standing in for the spark for it to follow (see [Development](DEVELOPMENT.md)).

## The eyes in the dark

`AmbientLife` adds pairs of eyes with no animal behind them. They appear on a spot 1.9 to 4.5 glow radii from the spark, which is 3.8 to 9 m while moving, and never where the torch is a third of `light.eyeshineBrightness` bright. They vanish when the spark comes within 1.4 glow radii or the torch lights them that brightly.

## Looking at a discovery

`AttentionTracker` handles a visitor who points at a discovery they can see: one that is revealed, or whose eyes glint, within the beam's moving reach of 40 m.

- **What counts as pointing.** The pointer must be within 0.28 screen units of the discovery (`investigateRadius`). Within 10 m of the spark (`investigateDistance`) that is enough. A farther discovery counts only once the visitor moves the pointer onto it, off the trail itself, because far down the trail a discovery often sits right where a pointer following the trail already is. Without that, simply following the trail slowed the visitor to the glide about a sixth of the time.
- **Holding travel.** Pointing at a discovery caps the track factor, so the visitor slows to the glide below rather than travelling on, even where the pointer still overlaps the trail. The discovery slides outwards on screen during the glide, so a pointer left where it was keeps counting as on it until the visitor moves it. Otherwise a still pointer would end up over the trail and send the visitor past at full speed.
- **Gliding closer.** Steering towards the discovery keeps a glide going even after the pause begins. It is quick towards a far discovery and slows in proportion to the distance left as it nears it. The glide ignores the rule that brings a still mouse to rest, because it ends by itself near the discovery. It stops with the spark `approachStandoff` (5 m) short of the nearest edge of the discovery's body in a straight line, so the spark stops well clear of it rather than washing it out or passing through it. All travel is limited so that it can stop there, slowing harder than `travel.approachDeceleration` where there is too little room. If steering begins when the visitor is already at or inside that stopping point, travel stops at once. It also stops before the discovery would drift off the edge of the screen, measured on the screen the visitor sees. A narrow screen turns a long way towards a finger held near its side (`travel.lookAround`), so a view looking straight along the trail would put a discovery in plain sight beyond its edge and stop the glide at once.
- **Turning towards it.** While the visitor points at a discovery, or once one is revealed off the side of a narrow screen, the camera turns towards it just enough to bring it half way in from the edge of the view, by up to 30° sideways and 15° up or down (`approachTurn`, `approachTilt` and `approachTurnTo`). Without that, a discovery already near the edge would count as arrived and hold the visitor still. The camera already turns a little towards the pointer (`yawFollow`), and on a narrow screen the view may also have turned towards a finger held near the side, so this turn adds only what those leave. The glide follows the trail, so a discovery well off to the side is approached only as near as the trail allows.
- **Dismissing.** Once revealed, the discovery is set aside when the visitor moves the pointer back down the trail, or after 6 s of looking at one beside the trail. A pointer simply left resting over the trail does not dismiss it. On touch, lifting the finger to stop leaves the guide point over the trail, and the visitor must still be able to reach for what the pause revealed.

## What each rule measures from

| Rule | Measured from |
|---|---|
| Pause placement band | The torch now, and the torch settled at the spark's resting point |
| Cue placement band | The spark |
| Leaving | The spark and the torch |
| Eyeshine fading with distance | The spark |
| Eyes put out, and idle motion | The torch's brightness on the brightest part of the body |
| Counting as found | The torch's brightness on the dimmest part of the body |
| The snake's threat display | The spark |
| Noticeable enough to glide towards | The spark |
| Ambient eyes appearing and vanishing | The spark and the torch |
| What the visitor sees lit (materials, the shaped light, the outline) | The torch |

Every distance in the table is measured to one point on the discovery, half its scale above its anchor (`bodyCentre` in `discoveries/reach.ts`), which is half a metre at scale 1. It is not the middle of the species' measured body, which the light rules use. The point sits well above a snake, goanna or echidna, which stand a few centimetres to 0.3 m tall, and below the middle of a hiker 1.75 m tall. At the distances the rules use, that changes them by only a few centimetres.

Before the torch, the rules measured from the spark while the light was drawn from a centre a little ahead of it, and in a long pause a discovery could count as found while it was still dim. The rules and the drawing now share the torch's shape and its brightness, so they agree on where the light falls and how bright it is. The only difference is each material's share, which the rules leave out on purpose.
