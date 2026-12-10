# Wind Gardens: star 1 (issues #3 to #6)

Wind Gardens replaces the old "Meadow Planet" as the first of four stars. It is built by `js/wind-gardens.js` and wired into `index.html` by a handful of hooks. The gate at the end still launches to the next existing planet.

## Run it

```
python3 -m http.server 8765
# open http://localhost:8765/   (Three.js r128 and GLTFLoader load from CDNs)
```

Desktop controls: `WASD` or arrows move, `Space` jumps (press again in the air), `J`, `F` or `K` punch, drag to turn and tilt the camera, mouse wheel zooms, `R` or the ⟳ button resets the camera. Touch: left stick moves, **Jump** button (tap again in the air), **Punch** button, one finger on the right side turns and tilts, two fingers pinch to zoom.

## Route (arc length `s` from the landing, `l` positive to the hero's right)

| s | What | Teaches |
|---|---|---|
| -15..20 | Landing meadow at night, flags, the glow of the brother's lantern over the horizon; Mario thinks aloud (below) | Find the goal |
| 22 | Punch crate | Punch |
| 34 | Mushroom walker, alone on flat ground | Step aside, punch it |
| 40..46 | Stone pedestal, 3.4 high | Double jump (single jump tops out at 2.76) |
| 50 | Winged winged turtle, alone in an open meadow | Shadow telegraphs the dive; punch it while dazed |
| 57..66 | Training trench, 3 deep, net floor | Safe place to miss; walk or jump out |
| 66..69 | Wind path with cloth flags | Read the wind |
| 69..125 | Bridge over a canyon ring: three wind passages (below) | Read each gust from its flag, then double jump |
| 124 | Red brake lever | Punch to stop the mill |
| 129.5 | Four blades; only blade 0 has a ladder | Stop it pointing down (within 22°) |
| 131..135, l 2..10 | Balcony with the brother | Landing here triggers the rescue once |
| 150, 152 | הסימן הצבוע cart rolls in, gate opens | Leads on to the next star |

The canyon is a full ring around the planet, so the bridge is the only way across. Falling in sends the hero back to the last checkpoint with no health loss. Checkpoints: `landing` s 0, `training` s 54, `bridge` s 70, `island1` s 86.5, `island2` s 102, `windmill` s 125 (the two islands do not add a split time). They are defined in `LAYOUT.checkpoints` and restore position, heading and velocity. the hero's health returns to full only when enemies knock it to zero.

## The bridge: three wind passages (issue #134)

The bridge has four planks and three gaps over the canyon (s 72 to 122.5; every gap drops into it, both ways). Each gap has its own gust, on the level's own clock (`S.gustT`, advanced by the frame's `dt`), so the checks step it exactly. A gust pushes only in the air, as a speed added to where the hero steers (he runs at 8.5); on a plank he is safe. Over the bridge the meadow wind fades out, so a calm is really calm. The rule of #87 stays: during the first jump nothing pushes along the bridge, so only a double jump crosses.

| Passage | s | Gust | What it teaches |
|---|---|---|---|
| 1 | 76.25..85.5 (`gap1` 9.25) | across, always to the right, 8 units/s, 3.9 s on, 2.1 s calm | Wait for the calm: in the gust the hero is blown off the side |
| 2 | 91..101 (`gap2` 10), island 4 to the right | across, right then left, 4.5 units/s, 3.2 s each with 1 s calm between | The wind changes sides: jump when it blows toward the island (going back, the other way) |
| 3 | 106..121 (`gap3` 15) | along, forward then back, 5 units/s, 3.2 s each with 1.6 s calm between | Ride it: the gap is wider than any double jump in the calm (13.4, 14.3 with the coyote window); the gust going your way carries you over |

Reading the wind before the jump: a flag at each end of each passage points where its gust blows and hangs limp in the calm; on the bridge the wind streaks around the hero (`GameFx.wind`, `?fx=-streaks`) show the gust of the passage ahead even while he stands; a rushing sound (`gust` loop in `js/sfx.js`) swells with the gust from the middle of the gap; and one hint at the first edge says to look at the flag before each jump. Islands are 5.5 and 5 long, more than the most a double jump lands past their near edge, so holding forward after a landing still leaves room to stop. All values are in `TUNE.bridge` (gap lengths, reload) and `TUNE.wind.pass1..3Push/Cycle/Calm`, and in the tuning panel.

Measured with `tools/route-check.js` (game logic in headless Chromium, not feel): a jump at a random moment lands 33%, 43% and 40% of the time at passages 1 to 3 (a fine sweep over two cycles), and 2 of 20 seeded random crossings of the whole bridge succeed.

## The story talks: why the windmill (issue #156)

A journey now starts at night (`TUNE.day.startAngle`, -175: just past midnight), so on landing the glow of the brother's lantern is the brightest thing on the horizon. The night passes quickly (`morningHold`) and the sun comes up about 56 s into play; the talks hold the world, so that time is all walking.

- **The landing** (`landingTalk`, once per run, 0.5 s after the hero is down, s < 12): Mario thinks aloud, nine lines, with the gestures `think` and `shade` (new in `HERO_GESTURES`), `point` and `fist`. He asks where his brother is (they were flung together, so he cannot be far), guesses that Luigi, afraid of the dark, lit his lantern, sees the glow flash long, short, short (the brothers' sign from the Home Star), and guesses why it is up on the windmill: he climbed to look for Mario from above, and if he does not come down he is stuck. Shots: his face from the lantern's side, then over his shoulder to the light and the mill.
- **The windmill** (`millTalk`, once, on the ground past the bridge, s 123 to 129): Luigi calls from the balcony and answers: he climbed the ladder blade to look for Mario, the wind turned the blades and took the ladder up. Mario works out the lever puzzle (stop the blades with the ladder down), and Luigi points at the red lever. From here Luigi stops signalling and holds the lantern low (`S.lampSteady`). Luigi is shot from the open end of the balcony, clear of the tower and the blades.
- The reunion bubble (`updateRescue`) now closes the thread: "ידעתי שתראה את העששית בלילה!"
- The lantern keeps its own clock (`S.lampT`) so it goes on blinking during the talks.
- The mechanics checks skip the talks (`__dbg.noLevelTalks`, set by `tools/harness.js` unless `levelTalks: true`). `node tools/wind-talk-frames.js <label>` reads both talks line by line and writes `docs/frames/wind-talk/<label>.jpg`.

## Night lights (issue #156, rounds 2 and 3)

Moshe, 10.12.2026: "the lights should affect the shading around them, the halos should look more real, no tall column of light." All of it is in `js/wind-gardens.js`.

- **The lantern lights its surroundings:** one `PointLight` on the lantern, without a shadow (warm, range 11), that flashes with the signal and flickers a little like a flame. Luigi, the deck, the rail and the tower take its light and shading. It is the one exception to rule 5 of `docs/performance-rules.md` (no extra point lights): `?fx=-lampLight` turns it off, and it is never built on the low tier.
- **Halos like light:** one shared 128×128 texture with the falloff of light in air, `1 / (1 + (r / core)²)`: a small hot core and a long soft tail, instead of an even disc. The lantern has a core, a warm halo and a glint that keeps a fixed size on screen, so it stays a visible point from far away. Between the flashes the flame still burns low, so it never goes black.
- **No column of light.** From the landing the lantern is just under the curve of the star (23 high, 140 away), so what shows there is its light scattered in the night air over the hill: a wide, faint gaussian glow (`skyGlow`, its own texture) above the balcony that blinks with the signal and fades as the hero comes within 45 to 100 units.
- **Light on the ground:** a warm pool on the balcony deck around Luigi, and a pool on the grass under each lamp on a post (one instanced mesh for all of them). Both are additive and lie on the surface (`?fx=-lampLight`).
- **The edge markers:** the bulbs are one instanced mesh and the halos one set of points on the light texture (were two spheres a marker, 54 draw calls).

Measured with `node tools/night-light-frames.js <label>` (fixed cameras at night; `docs/frames/night-light/before.jpg` and `after.jpg`): draw calls at the landing 265 → 216, on the bridge 193 → 164, at the mill and the balcony +1 (146 to 149); triangles within 4 thousand either way. The cost of the point light is per pixel on every lit surface and does not show in these counts; it was not measured on a real device.

## Mechanics (#4)

- Double jump: one extra jump in the air, restored on landing, with a 0.1 s coyote window after walking off an edge.
- Punch: 0.38 s swing, lunge of 3.5 units/s, hit resolves at 70% of the swing in a sphere of radius 2.4 centered 1.1 units ahead and 0.9 above the hero. It breaks the crate, defeats a mushroom walker, defeats a grounded winged turtle and pulls the brake lever. Stomping a mushroom walker also works.
- Damage: contact with a charging mushroom walker or the winged turtle's dive costs one of three hearts, knocks the hero back and gives 1.6 s of invulnerability. At zero hearts the hero returns to the checkpoint with full health.
- Camera: default sits behind and above the hero (horizontal 8.5, height 3.4). Vertical drag tilts (0.1 to 1.15 rad), wheel or pinch zooms (4.5 to 16), reset restores both. While airborne the look target moves 3.5 ahead so the landing stays in frame. All of these live in `TUNE.camera` (`js/tuning.js`).
  - Ground: `WindGardens.cameraFloor(pos)` gives the height of the first surface under any point, from `terrainH` and the solids (a solid counts only when the point is not below its underside, so the space under the balcony stays free). When the ground hides the hero, the camera first lifts along its arc (up to 0.72 rad more pitch), then whatever is still blocked is pulled in along the ray toward the hero. It is never pushed away from him. The old code tried to push the camera outside `radius + 1.6`, but overwrote its own position with the planet centre before reading the direction, so in the trench or at low pitch the camera dived into the planet.
  - Distance: the camera is never further from the hero than zoom + the airborne extra (1.2). The one exception is the brake-lever framing below.
  - Walls: a ray from the hero to the camera is tested against the tower, roof, balcony and pedestal, and the camera is pulled in 0.8 short of the first hit.
  - Pull-in never brings the camera closer than 1.4 units. If even that point is too close to the ground (the hero knocked into a narrow pit by the trench wall), the camera is lifted straight up until it clears the surface under it (23.11.2026; this was the flaky `trench-wall` case in `tools/camera-check.js`).
  - Camera shake (hits, slams) moves where the camera looks, not where it stands, so it can never push the camera into the ground or past the zoom limit.
  - Brake lever: between s 114 and 128.5 the camera backs off up to 8 units and aims 40% of the way toward the hub, so the lever, the ladder blade and the balcony fit in one frame (issue #5, frame 3). It fades in and out over about a second.
  - Climb and rescue: `WindGardens.cameraShot` gives fixed shots. During the climb the camera sits in front of and to the left of the mill, below the hub, so neither the left blade nor the tower can come between it and the hero. During the rescue it looks from the open (+l) end of the balcony, on the tower side of the blade plane. When the shot ends, control returns over 1.3 s, and the follow camera starts from where the shot camera was. On the balcony the follow camera looks from the open end, unless the player has turned the camera in the last 2 s.
- Ground model: the base sphere plus `terrainH(s,l)` (trench and canyon, drawn into the mesh), plus solid boxes and the tower cylinder. the hero stands on a top within 0.65 above his feet and is blocked by a body that overlaps him. A void cell (canyon with no plank) has no ground.

## Day and night (#5)

`js/day-cycle.js`. One full cycle takes `TUNE.day.length` seconds (300 by default). A journey starts just past midnight (`TUNE.day.startAngle`, issue #156) and the sun rises behind the hero about a minute into play.

How the rotation works: the planet stays still and the sun direction turns around the planet's axis (option A in `docs/next-steps-star1.md`). From the ground this looks the same as a turning planet, and physics, enemies, camera and every world coordinate stay untouched. Option B (turning the planet group and carrying everything in its frame) was not needed. The axis is the route's right-hand direction, so the sun crosses the sky along the route: it rises behind the hero at the landing, stands over the route at noon and sets behind the windmill.

- Light: one directional sun. Sky colour, fog colour and range, the hemisphere (ambient) light, the purple rim fill and the stars all follow the sun's elevation over the middle of the route (s 70), interpolated between six key frames (night, twilight, sunset, golden, morning, noon). Stars show only once the sun is under the horizon. A sun disc follows the camera far away.
- Speed curve: `TUNE.day.morningHold` (0 to 0.9) makes the sun move slowly around noon and quickly around midnight, so most of the cycle is daylight. At 0.35 roughly 60% of the cycle has the sun up.
- Night: `TUNE.day.nightDarkness` sets how dark it gets, `TUNE.day.minAmbient` is the floor for the ambient light. At night the edge markers (gap edges, bridge ends, trench rim, pedestal top, balcony, lever), the tower windows and a warm ring around the koopa's shadow brighten, and the lantern's glow and the light it throws grow (see Night lights). The hero's own textures glow faintly (emissive), without adding a light.
- Pause and restart: time advances only inside `updatePlaying`, so a paused game pauses the cycle. `resetGame` returns it to the night start. Other planets and the menu keep the old night sky.
- QA: `__dbg.DayCycle.setMoment("morning" | "noon" | "dusk" | "twilight" | "night")`.

## Look (#5)

- Canyon: its own fine mesh (`buildCanyon`, 0.5 units along the route, finer near the route across it), displaced by the same `terrainH` the physics uses, with strata colours that darken and turn blue with depth. The coarse planet sphere is pushed out of sight under the strip.
- Windmill: four broad blades. Three have a lattice frame and one long cloth sail that billows with `GameShared.wind`. The ladder blade has no sail, glowing rungs and a red pennant at the tip. The tower has a stone foot, a door and three windows.
- Windmill, second pass: an eight-sided tower (corners 4% outside the collision cylinder, a flat face toward the route) with timber corner battens and two bands, a stone foot with three steps up to a framed door, framed windows with sills, an eight-sided cap with a deep overhang on a timber curb and a gold finial. A timber housing with a small pitched roof covers the shaft where it leaves the tower (the shaft used to stop short of the wall). The hub has a cap and bolts that turn with the blades.
- Balcony: a plank deck on joists, an open rail on the tower side and the outer side so the brother stays in view, and no rail on the entry side (toward the hub) or the blade side. Below it, a timber trestle with cross braces down to the ground. The trestle is not a camera collider. Before and after: `docs/frames/windmill-before-after.jpg`.
- Depth: light stones along the path edges (the route also reads in greyscale), the path is lighter and the grass darker than before, and twelve low-contrast islands float far behind the route.
- Floating islands (#75): lowered by 15 units to a 40–100 unit altitude, with the same lateral positions and random sequence. Twelve-sided, four-ring rock bodies have chipped outlines and muted strata; the turf cap has twelve sides. Coarse `islandRock`/`islandTurf` grain uses the existing scenery-grain and relief switches, with a longer distance fade and the same pixel-footprint protection. Other grain profiles keep their original range. The 60 island meshes remain 60; island geometry rises from 1,308 to 2,592 triangles (+1,284). These are geometry counts, not rendered frame measurements. Browser regression checks and before/after frames are blocked in the current executor by Chromium's `socket() failed: Operation not permitted`; rendered draw calls, full-frame triangles and visual approval remain unverified.
- Path: its own ribbon mesh (`buildPath`) that follows `terrainH` every 0.5 units, wobbles at the edges and fades into the grass through vertex alpha. The coarse planet triangles under it keep the grass colour. It stops where the ground dips (trench, canyon).
- Sky: a dome that follows the camera (`DayCycle`), zenith in the key frame's sky colour, horizon in the fog colour, with a soft glow around the sun. Far terrain now fades into the sky instead of a flat backdrop.
- Trench and net: the trench has its own fine strip like the canyon (`TRENCH_STRIP`), since the coarse triangles covered the trench floor. The floor is a darker brown, and a light rope grid (`buildNet`, a canvas texture) lies 0.08 above its lower part. The net, the grass and the canyon read apart in greyscale (`docs/frames/net-and-gap.jpg`).
- Grass: the tufts are clumps of five thin blades (`grassClump`) that sway with `GameShared.wind` in the vertex shader (one shared material, the instance position sets the phase). 900 smaller clumps line both path edges from 3.9 units out, so the hero's feet and the path edge stay clear. Grass does not cast shadows, to keep the shadow pass cheap.
- Shared kit: `box()` and `cyl()` reuse one geometry per size and one material per plain colour (planks, posts, rails, crate, balcony, blade frames). Parts with options (glowing rungs, the lever knob) keep their own material because they change at run time. On the Wind Gardens group this took materials from 231 to 100 and geometries from 393 to 267; draw calls stay at about 349, since the meshes are not merged.
- Pedestal: a dry-stone block, staggered courses of stones (one instanced mesh with per-stone colour) flush with the collision box, with a grass cap.
- Enemies: built in `js/characters.js` (third pass, `docs/characters.md`). The mushroom walker has a shaded rust cap with cream spots and a leaf sprout, amber eyes that blink, grumpy brows and feet that waddle; the winged turtle has a glossy shell with raised plates, aviator goggles, a two-part beak and wings that fan out to the side. Sizes and the parts the behaviour code moves are unchanged. Stars circle the turtle's head while it is dazed on the ground, the moment to punch it.
- Ground and grass, second pass: the meadow uses one colour per vertex and normals straight out from the planet, so it shades as a soft surface instead of large flat triangles. Grass clumps are bent five-blade strips, double-sided with the normal kept up, with a colour per clump in large soft patches. 5200 clumps (scaled by `QUALITY.grass`) are spread with a bias toward the route, plus 2200 along the path edges. `docs/frames/enemies-and-grass.jpg`.
- Night: the path glows faintly (emissive up to 0.16 at night), so the route stays a lighter band in the dark.
- Shadows: the sun casts a shadow map (2048, 1024 on touch screens) over 76×76 units centred on the hero. Trees, flowers, the bridge, the mill, enemies and the hero cast; the ground only receives. The canyon and trench strips neither cast nor receive, since their self-shadow ended in the straight edge of the shadow map. A soft round shadow also sits straight under the hero on the first surface below him and fades with height, so the landing spot reads during a jump at any time of day.
- Each effect can be switched off for measurement: `?fx=-day,-canyon,-windmill,-markers,-islands,-stones,-path,-shadows,-sky`.

## Performance (docs/performance-rules.md)

- Level of detail: each planet's decoration sits in `p.detail`, drawn only on or near that planet (`updatePlanetDetail`).
- `mergeStatic` bakes every static part with a plain kit material into one mesh per material: draw calls went from 429 to 310 with no visible change.
- Quality tiers (`QUALITY` in `js/tuning.js`, `?q=low|medium|high`) set the shadow map, grass density and pixel-ratio cap. Automatic resolution steps the pixel ratio down when frames run slow (off with `?q=` and in tests).
- `?tune` shows live fps, slowest frame, draw calls, triangles, tier and resolution.

## Tuning (#3, #4, #8)

All values that need a play session are in `js/tuning.js`: the three gap lengths and the gusts of the bridge passages, blade stop window and speed, how long the brake slips, goomba sight, warning, charge and dizzy times, koopa follow, shadow flash, dive and dazed times, wind drift, camera defaults and limits, day length, speed curve and darkness, and the grain on ground and natural objects on all four stars (colour grain and relief, 1 = as designed, 0 = smooth). Press `` ` `` in the game (or open it with `?tune`, which also shows a ⚙ button for touch) to change them with sliders while playing. **Save** keeps them in this browser, **Defaults** clears them, **Copy values** copies them as JSON for the issue. The gap lengths need a reload. The panel also shows the time of day with buttons to jump to it, and the split times of the run (landing, training, bridge, windmill, rescue) in game time. The child test sheet is `docs/child-test-sheet.md`.

## Shared state (#2 contract)

`GameShared.wind.direction` and `.strength` are written once per frame by the level and read by the flags, the windmill sails and the hero's drift (`TUNE.wind.drift` × strength, 0.65 by default, half on the ground, only between s 60 and 125). `GameShared.sky` (`elev`, `daylight`, `night`) is written by the day cycle and read by the level for its night details. `GameShared.brake.engaged` is set by the lever and read by the blade animation and the lever pose.

## Characters (#6)

The brother, the mushroom walker and the winged turtle are built in `js/characters.js` (`docs/characters.md`); the cart is still plain boxes, and the hero GLB is unchanged. The brother (knitted beanie, jacket, scarf, satchel) stands on the balcony with a lantern that flashes long, short, short every 6 s and lights the tower around him; at night its glow shows over the horizon from the landing. After the rescue he turns toward the hero, waves, and hops down to the cart.

The punch pose moves the right shoulder bone (`PUNCH_ARM` in `index.html`); the ladder climb raises both arms. The punch pose was checked in a side-view screenshot (arm extends forward); the climb pose has only been checked from behind.

## Test hooks and scripts

`window.__dbg` exposes `P`, `WindGardens.debug` (coordinates, state, enemies, `setBladeAngle`, splits), `DayCycle`, `place(s, l, h, back)`, `setCam(pitch, zoom)`, `cam`, `camFloor`, `step(n, dt)` to advance the simulation without rendering, and `pause`. They are for QA scripts and have no effect on play.

The scripts are in `tools/` (run `npm install` there once; they use the preinstalled Playwright Chromium and serve Three.js r128 from `tools/node_modules` because headless browsers often cannot reach the CDN):

- `node tools/route-check.js` - the bridge passages: a jump timed to the wind lands at each passage both ways, a jump in the middle of the gust that hurts falls (passage 3 also in the calm), one run across the whole bridge each way, the odds of a jump at a random moment and 20 random whole crossings, a single jump never crosses at any moment, and a fall comes back to the last flag; then punch on crate, goomba and dazed koopa, ignored goomba hurts, koopa dive hurts unless sidestepped, wrong and right blade, brake slip, climb, rescue once, gate, launch. `--shots` adds climb and rescue screenshots.
- `node tools/camera-check.js` - camera above the real ground, the hero in frame and the distance limit at seven spots (net, trench exit and wall, bridge, canyon rim, far planks, meadow) at the pitch and zoom extremes, plus walking out of the trench at low pitch. `--shots` adds screenshots.
- `node tools/frames.js` - the three #5 frames at morning, dusk and night, desktop and narrow landscape, into `tools/out` and `docs/frames/sheet-*.jpg`.
- `node tools/perf-check.js` - frame cost of each effect by switching it off. Software rendering, so only the differences between rows mean anything.

## What was verified, and how

All runs: headless Chromium with software rendering, driven through `__dbg.step`. Frame rate and load time were **not** measured (software rendering says nothing about a real GPU). Touch was only emulated (button positions and taps), never on a real device, and no child has played it.

- Bridge: see the table above and its measured odds. A single jump never crosses a gap (242 moments, both ways). A fall returns to the bridge flag or to the island before the passage, with full health.
- Wrong blade releases the brake after 3.2 s and allows a retry; correct blade starts the climb, rescue happens once, cart and gate appear, gate launches to the next planet.
- Mushroom walker hurts when ignored and is defeated by a punch at 4.7 units; crate breaks; grounded winged turtle is defeated by a punch; standing still under the winged turtle's shadow costs a heart, sidestepping does not.
- Pedestal cannot be climbed with a single jump and can with two.

## Open questions for Moshe

- Blade stop window is ±22° around straight down at 0.65 rad/s. Is it easy enough for ages 7 to 8, or should the window widen?
- The three bridge passages (issue #134) are tuned by measurement and automated runs, not by a child. Open: is passage 3 (ride the gust) understood without words, and are the windows (about 1 to 2 s per cycle) wide enough for ages 7 to 8 on touch?
- Real art (#5 touches) and a the brother GLB are still open.
