# The space around the stars and the opening screen (issue #36)

What the player should feel: the journey crosses a wide, varied space. Deep stars in many colours, the band of the galaxy, far galaxies and nebulae and the sun hang in the sky, and each star sits in its own corner of space with a landmark at a real place in the world, so it is clear where the hero is on the journey. Module: `js/cosmos.js`. Frames: `node tools/sky-frames.js <label>` (`docs/frames/sky-before.jpg`, `docs/frames/sky-after.jpg`). Checks: `node tools/sky-check.js`.

## What is in the sky

| Layer | Where | How it is drawn |
|---|---|---|
| Stars | a shell 9000 to 12000 away that follows the camera | 4200 points (medium 3200, low 2200), six colours from blue to red, sizes 1.7 to 6.8 px, a gentle twinkle in the shader. 45% lie along the band of the galaxy |
| The band of the galaxy | a great circle (`BAND_N`), at 8000 | 36 long glows stretched along it and 70 clouds on top, warm at its bright centre and blue elsewhere, pink knots where stars are born |
| Far galaxies | at 8000 | the big spiral (`GALAXY`, ahead and up from every landing), a round one, a small spiral behind, and 18 tiny ones |
| Far nebulae | at 8000 | five coloured patches off the band |
| The sun | the sun disc of `js/day-cycle.js` | a corona with streamers, rays and a wide warm glow around the disc, whenever the disc shows |

All the far layers are one merged mesh of quads (one draw call) over one texture atlas, 1024 square, made in code at load (`makeAtlas`, 16 cells: cloud puffs, the spiral, the round galaxy, a glow, a flare, two comet tails, the corona and a wisp). Nothing is downloaded.

## The four regions

Each landmark is placed from the landing of its star: an elevation and an azimuth as seen by the landing camera (which looks along world +z), and a distance (`skyPoint`). They stay at those places in the world, so from every other star they show smaller and in another direction.

| Star | Region | Landmark | From its landing |
|---|---|---|---|
| 1 Wind Gardens | The Comet's Trail | a bright head and two tails (a thin blue ion tail and a wide dust tail) rising across the sky to the right | 9° up, 30° left, 700 away |
| 2 Basalt Mines | The Meteor Field | a slab of 380 basalt rocks (one `InstancedMesh`, 20 triangles each) turning slowly, with faint dust | 11° up, 10° right, 640 away |
| 3 Ink Swamp | The Ink Nebula | 24 violet, magenta and teal clouds, 7 young stars and a teal wisp, plus 14 clouds all round the star | 14° up, 12° left, 680 away |
| 4 Furnace Moon | The Black Hole's Rim | a quad with its own shader: a black shadow, a photon ring, a tilted disk that swirls and is brighter on one side, the far side of the disk bent over the top, and a warm glow | 5° up, 14° right, 700 away |

By night (and in space) everything shows. By day the stars and far layers hide, as before (`tools/day-check.js`), and the landmarks stay faint, at 15%, like the moon by day; the rocks take on the colour of the haze.

## The flights

Every flight now has its own route (`Cosmos.flight`, a Catmull-Rom curve), passing close to the landmarks of the stars it joins. The length differs, so the time does too:

| Flight | Route | Length | Time |
|---|---|---|---|
| 1 to 2 | up from the gate, round the comet's head, through the meteor field, down to the mines | about 2145 | 7.1 s |
| 2 to 3 | up, along the ink nebula at about 200 from its heart (the young villain strikes on this one), down to the swamp | about 1475 | 4.9 s |
| 3 to 4 | up, straight at the black hole, slipping past it at 230, down to the furnace | about 1580 | 5.3 s |

- **Space in the middle:** `spaceFactor()` in `index.html` goes from 0 near any planet to 1 once the camera is 135 units clear of the ground. `DayCycle.apply` blends the sky, the haze, the light and the sun toward the look of space (`SPACE` in `js/day-cycle.js`, the same look as the opening screen), so the day's blue turns into black space and back at the landing. Halfway, out in space, the day turns to the next star's (`configureDay`), where the change does not show.
- **The camera** stays 12 units behind the hero and swings round with him, so he is in the picture with space ahead (before, it trailed some 75 units behind and he was a dot).
- **Space dust:** out in space and at speed, 340 grains of dust rush past the camera as short streaks drawn back along its velocity (`makeDust`, one `LineSegments`, the grains wrap round the camera in a box of 150). One draw call, only during a flight. Frame: `docs/frames/sky-dust.jpg`.
- **The launch hint** names the route: "Launching to Basalt Mines, round the comet and through the Meteor Field".
- The rocks of the meteor field keep 40 units clear of flights 1 and 2. The routes stay at least 40 units above the ground, terrain included (`sky-check`).

## Where the hero is (the HUD)

On a star the name at the top reads "Wind Gardens · The Comet's Trail" (the region hides on screens narrower than 820, where it would run into the objective). In a flight it reads "In space", and a small journey bar under it shows the four stars as dots, the ones already reached lit, and the hero as a red dot moving between them (`updateRouteBar` in `index.html`). Frame: `docs/frames/sky-hud.jpg` (on a star and in a flight, at 1280 and 740 wide). HTML only, no draw calls.

## The opening screen

- The camera hangs above the start of Wind Gardens' route and looks out over its horizon: the windmill below, the comet across the sky, the sun with its corona on the left, the band and the far galaxy. It sways slowly. Without the old orbit round the whole star, the screen costs 329 draw calls instead of 369 (budget 350).
- The dark layer over the scene is gone: a soft shade behind the title and a darker band at the bottom for the journey map and the credits.
- Above the title, the lantern's signal from the story: one long flash, then two short (CSS only).
- **The journey map** replaces the "Jump to star" row: the sun, then the four stars along a dotted route, each with its region's icon and name. A tap still jumps to that star (`#starPick button[data-star]`, as before).
- It fits without scrolling at 1280×720, at 740×360 (a phone on its side) and at 390×844 (a phone held upright); on short screens the tagline, the map title and the key list hide.

## Cost and switches

About 5 draw calls more than before on every frame (far sky, near landmarks, black hole, corona, rocks; the stars replace the old ones) and 8 thousand triangles for the rocks. Measured numbers, before and after, are in issue #36. `?fx=-cosmos` turns all of it off: the old white starfield, the old flights and the old menu camera (the HTML of the opening screen stays new).

## Not checked here

The speed on a real computer and phone (the nebula's clouds and the band are large transparent quads, which costs fill rate on a weak phone), and how a child reacts to the new sky.
