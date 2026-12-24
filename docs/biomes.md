# Deserts, mountains, plains, streams, lakes and a volcano (issue #93)

Moshe asked (4.12.2026) for desert, mountain and plain land on the three green stars, laid out differently on each, only where nobody plays: the route and its puzzles stay as they are. Rivers may come later. On the boss star, a volcano. Then, as a second step, streams and lakes on the three green stars (below).

The question this answers: when the player looks aside from the route, or comes in from space, do they see a varied world? Dunes, snowy peaks and open plains, in a different order on every green star, and on the Furnace Moon a tall volcano with lava in its mouth and smoke above it.

## How the land is built

`js/biomes.js` (`Biomes`) holds one map per green star. A map is a few areas on the sphere, each a union of round blobs whose edge wanders with noise, so an area reads as a coast and not as a row of circles. What lies outside every area is the star's own ground: the plain.

Each level makes its world in `configure()`: `bio = Biomes.make(theme, { R, dirAt, coordsOf })`. Then:

- **Height**: `bio.height(s, l)` is added to the level's `terrainH`, so the ground mesh, the physics and the camera agree, as before.
- **Colour**: `index.html` wraps the star's ground tint with `bio.tint(v, c)` (`biomeTint`), so the planet sphere and the fine strips near the route are painted alike.
- **Light**: `bio.normal(v, out)` gives the ground normal from the slope, so a mountain has a lit side and a shaded side. Where the biome adds nothing the normal stays radial, as it was.
- **The play belt**: a box in route coordinates (s, l) around the route. Inside it the height is zero and the colour is untouched; the land changes only from its edge outward, over a soft margin.

| Star | Desert | Mountains | Plain |
|---|---|---|---|
| Wind Gardens | golden dunes on the left, from the walkable edge to the far side | snowy peaks on the right, with low foothills near the route | green, behind the landing and on the far side |
| Basalt Mines | red sand with flat-topped mesas, behind the landing and on to the far side | dark basalt peaks on the left | golden savanna on the right; the jungle stays round the route |
| Ink Swamp | pale salt flats on the left | a misty ridge on the right and beyond the gate | the swamp's own plain behind |

### Star 1: the rings and the walkable land

- The training trench and the canyon are rings round the whole star, and the canyon must stay a ring that only the bridge crosses. Their fine strips reach |l| 165. So no biome height falls in the band s 47 to 135 at any l (`valleys`): the sand fades out over 8 units, the mountains sink over 24, and the canyon runs through a pass.
- The hero walks over the whole star (issue #175, `docs/scenery.md`; until then a wall stood 100 units off the route), into the dunes and up the mountains, and stands on the drawn triangles there (`Cells.groundOf`). What follows is how it worked with that wall, and still does with `?fx=-roam`. The planet sphere is about 4 units per triangle, too coarse for a dune or a ridge, so on that land he stands on the triangles as they are drawn, not on the exact height: `Biomes.meshGround` keeps the triangles with relief within reach, finds the one under (s, l) and answers where the line from the star's centre meets its plane, as a ray cast on the mesh would (a mix of the corner heights missed the plane by 0.16 units on a steep foothill). `terrainH` asks it only outside the play belt, so the belt is exactly as before.
- Trees, flowers, grass and stones are scattered with the same random stream as before. Plants that would fall on sand, rock or snow are left out after the draw, so everything near the route stands where it stood.
- Footsteps on sand sound and puff like dirt, on rock and snow like rock (`bio.surface`).
- The floating islands float above a mountain, never in it.

## Streams and lakes

Moshe asked (4.12.2026) for streams and lakes on the three green stars, by the same rule: the play belt does not change, and the water lies only in the land around it.

The question this answers: when the player looks at a green star from space, or leaves the route on Wind Gardens, do they see streams that come down from the mountains into lakes, in a different place on every star?

| Star | Lakes | Streams |
|---|---|---|
| Wind Gardens | at the foot of the foothills right of the route; an oasis in the dunes left of the landing; a big lake on the far plain; a lake in a valley among the peaks | a waterfall down the foothill face into the first lake (seen from the route at s 36, looking right); a river from the peaks behind to the big lake, 222 units; a stream down the valley into the valley lake |
| Basalt Mines | an oasis among the mesas behind; a watering hole in the savanna on the right; a lake in a valley behind the basalt peaks on the left; a small spring far out in the savanna | two streams from the basalt peaks into the valley lake; a river from the spring to the watering hole, 120 units |
| Ink Swamp | a dark lake on the swamp plain behind; a pale salt lake on the left; a lake under the ridge beyond the gate | a river from the misty ridge to the dark lake, 260 units; a short stream from the ridge into the lake beyond the gate |

How the water is made (`js/biomes.js`, `water` in each map):

- **The line.** A stream is a smooth line through its points (centripetal Catmull-Rom), a point every 2 units. On level ground it wanders up to 3 units aside; down a slope it keeps to the gully.
- **The level.** A lake lies 0.45 (`FREE`) under the lowest ground round it. A stream lies 0.45 under the lowest ground across its bed and the first 2 units of its banks, with the lakes already dug, and never rises downstream; a lake is no higher than a stream that enters it. So a stream runs down in steps: level stretches, and a waterfall wherever the ground drops.
- **The ground.** `bio.height` digs a bowl under the water, `depth` deep with a flat bed, and banks that climb back over 6 units (`BANK`). Each stream digs only by its nearest stretch: a lower stretch reaches back up the stream with its round end, and on a steep face its lower level used to cut a hole under the water above. Digging only lowers the ground. A stream bed reaches at least 4 units on each side of the line: the star's triangles are about 3.6 units across, and a narrower bed slipped between their corners and showed from space as a row of beads.
- **The water.** One mesh per star, built by `bio.buildWater(bodyGeo)` from `buildPlanet` in `index.html`, in the star's detail group: a ribbon of 7 vertices across each stream (a section every 2 units) and a round sheet for each lake (7 rings of 40). The sheet reaches 4.5 units (`SHEET`) past the shore, under the banks. Past the shore each vertex goes a unit under the ground as drawn: `drawnGround` finds the star's own triangle under it, because the coarse mesh cuts the top of a steep bank by up to 3 units, and a sheet placed by the height function stood out over it. A stream's water also hugs its bed as drawn: at each vertex it is at most its depth less 0.1 over the drawn bed, and in the middle at least 0.15 over it. So a waterfall, which the coarse mesh cannot follow, neither breaks nor hangs over a hole.
- **The look.** Vertex colours from shallow at the shore to deep in the middle (relative to each lake's or stream's own depth), bands that run with the current, a slow shimmer on the lakes, and the sky's colour at a low angle (the fog's colour, so it follows the time of day). `MeshStandardMaterial` with `onBeforeCompile`; it casts no shadow and takes the sun's shadows.
- **The shores.** `bio.tint` paints a sandy shore, green growth round the water in the desert and on the plain, and the bed's colour under the water. `bio.allows` keeps every plant and stone out of the water.
- **Star 1.** The hero walks up to 100 units off the route all round the star, so all its water is 0.5 deep, to his knee, and he stands on the drawn bed (the dug triangles join the dunes and foothills in `Biomes.meshGround`). One exception: on the waterfall down the foothill face the sheet leans at 60 to 66 degrees, so measured straight up from his feet the water reads up to 0.85, though across the sheet it is about 0.35 thick.

What is seen: from space, a stream and a lake on every green star. From the route of Wind Gardens, the waterfall on the foothill face (from s 36 looking right, and far off from the bridge); off the route, the lake at its foot and the oasis in the dunes. On stars 2 and 3 the water lies beyond the jungle and over the horizon of the route: it shows from space and on the flight in (a star shows its detail, the water with it, within 3.2 radii of its centre on the flight and within 1.5 radii of its ground otherwise: `updatePlanetDetail` in `index.html`). From far off, where a star draws only its sphere and not its detail, the beds show in the bed's colour and the water does not (an open box).

![Before the water: the stars from space](frames/biomes/water-before-space.jpg)
![With the water: the stars from space](frames/biomes/water-after-space.jpg)
![With the water: Wind Gardens from the route and off it (the last two views: the lake under the foothills, the oasis)](frames/biomes/water-after-ground-star1.jpg)

The ground views of Wind Gardens before the water: `frames/biomes/water-before-ground-star1.jpg`.

## The volcanoes

`buildVolcanoes()` in `js/furnace-moon.js` builds two from the table `VOLCANOES`, both on the crater walls, clear of the lava lake and the chasm, which both run round the moon:

- **The first** on the left between the two fights (s 82, l -66). It replaces the left one of the three small cones (s 100, l -38). Foot 36 units in radius; the summit stands 49 units over the base sphere, about 37 over the wall under it.
- **The second, taller** (Moshe, 6.12.2026: the half-built cone on the right should become a volcano too, a taller one) on the right of the slope and the bridges (s 68, l 77). It replaces the right cone near the route (s 60, l 37). Foot 46 units, crater 78 over the wall, about twice the height of the first (Moshe asked twice for a taller one), its lava breach facing the route and the landing. The wall of the landing rim hides it from the landing itself; from the slope, the bridges and the shore it fills the right of the view. The small far cone (s 150, l 34) stays.

Each one has:

- **Rock**: its own mesh (a name each, so the checks find the first one), a polar grid (31 rings, 64 around), a concave cone with gullies, a rim lip with a breach where the lava pours out, and a crater. Vertex colours from scorched black at the mouth to ash on the flanks, the inside lit orange by the lava. The `islandRock` grain.
- **Lava** (both in one mesh, the lava shader of the crater lake on the same clock): the lake in the mouth and three streams down the flanks.
- **Smoke** (both in one batch, 18 billboards each): rises from the mouth, swells, leans away from the route and fades; the lowest puffs glow from the lava below. Fog and night tint as the clouds of star 1.
- **Eruptions** (both in one batch, 57 billboards each): every volcano erupts on its own clock (the first every 14 s, the second every 19 s, out of step). A flash rises over the rim and fades in about 2 s; 56 lava bombs leave the crater over 1.6 s, about half as a fountain over the mouth and the rest flung far up the sky, and fall on ballistic arcs until they meet the slope, drawn stretched along their flight and cooling from yellow to dark red. The smoke let out during the eruption is bigger, darker, rises faster and glows longer. All of it moves in the shader on the level's clock (`eruptAge` gives the same clock to JavaScript and the checks): no work on the CPU per frame.

The batches that the shader moves carry their own bounds round both volcanoes and are culled like any mesh.

![The second volcano made taller (78 over the wall): from the bridges at 0.5 and 1.8 s into an eruption, from the shore and from fight 1](frames/biomes/east-volcano-taller.jpg)

![An eruption of the second volcano, from the bridges, at 0.5, 1.6 and 3 s, and of the first from the shore](frames/biomes/eruption.jpg)

Seen from the landing and the slope (ahead and to the left), and beside the hero in both fights. It never covers the black hole of the battle sky (checked ahead, aside and behind).

## Switches

- `?fx=-biomes`: no biome world, every green star as it was.
- `?fx=-volcano`: no volcanoes, the two small cones they replace return.
- `?fx=-water`: no streams or lakes; the land exactly as it was before them (checked).

## Checks and frames

- `node tools/biome-check.js`: opens the game with `?fx=-biomes,-volcano`, then as it is, then with `?fx=-water`, and checks that `terrainH` inside every play belt is identical, that every decoration near the route of star 1 stands where it stood, the layout of each star, that the new land is in view from the landings, that the trench and canyon stay rings, that no plant stands on sand or rock, that on the dunes and up a foothill the physics stands the hero on the ground as drawn (a ray cast on the planet mesh, within 0.05 units) and his feet neither sink nor float beyond the game's own margin, that the volcano is in view and clear of the black hole, and the draw calls and triangles.
- For the water it checks, on every green star: at least two streams and two lakes; every stream runs downhill all the way and ends in its lake; looking down, water shows along every stream and over the middle of every lake; no sheet in the air (every vertex of the water over the drawn ground is over water) and no water hanging over a hole (over the drawn ground no deeper than its own depth, + 0.2); no plant, tuft or stone in the water; from space (the four views of the frames) a stream and a lake. On Wind Gardens: within the hero's reach no water deeper than 0.5 (+ 0.02, the sag of the flat triangles); from the route at s 36, looking right, lines of sight reach the waterfall; the hero wades the lake and the stream where it runs out over the foot of the foothills, on the drawn bed, the water at most 0.5 at his feet. With `?fx=-water`, the land is identical away from the water (past its banks and one triangle more) and never higher anywhere.
- `node tools/biome-frames.js <label>`: ground views from each route and each star from space, with draw calls and triangles; contact sheets in `docs/frames/biomes/`. On Wind Gardens two views off the route: the lake under the foothills and the oasis.

![Before: the stars from space](frames/biomes/before-space.jpg)
![After: the stars from space](frames/biomes/after-space.jpg)
![After: Wind Gardens from the route](frames/biomes/after-ground-star1.jpg)
![After: Basalt Mines from the route](frames/biomes/after-ground-star2.jpg)
![After: Ink Swamp from the route](frames/biomes/after-ground-star3.jpg)
![After: the Furnace Moon and its volcano](frames/biomes/after-ground-star4.jpg)

The same ground views before the change: `frames/biomes/before-ground-star1.jpg` to `before-ground-star4.jpg`.

## Cost

`node tools/biome-frames.js before` (on the base, `8b9b65a`) and `after`, at noon, 1280x720, headless SwiftShader: draw calls and triangles per view.

| View | Draw calls before | after | Triangles before | after |
|---|---|---|---|---|
| Wind Gardens, s 0, ahead | 251 | 251 | 321,698 | 294,789 |
| Wind Gardens, s 0, left | 45 | 43 | 335,202 | 308,225 |
| Wind Gardens, s 0, right | 48 | 48 | 295,454 | 268,545 |
| Wind Gardens, s 0, back | 31 | 31 | 401,362 | 374,453 |
| Wind Gardens, s 36, left | 66 | 68 | 339,938 | 314,291 |
| Wind Gardens, s 36, right | 66 | 65 | 300,312 | 273,383 |
| Wind Gardens, s 88, right | 66 | 66 | 297,740 | 270,831 |
| Wind Gardens, s 128, left | 75 | 74 | 338,258 | 311,301 |
| Basalt Mines, s 0, ahead | 189 | 189 | 284,356 | 284,356 |
| Basalt Mines, s 0, left | 37 | 37 | 189,946 | 189,946 |
| Basalt Mines, s 0, right | 39 | 39 | 267,362 | 267,362 |
| Basalt Mines, s 0, back | 37 | 37 | 256,654 | 256,654 |
| Basalt Mines, s 101, left | 48 | 48 | 186,800 | 186,800 |
| Basalt Mines, s 101, right | 51 | 51 | 303,586 | 303,586 |
| Basalt Mines, s 140, ahead | 26 | 26 | 187,876 | 187,876 |
| Basalt Mines, s 165, back | 179 | 179 | 242,766 | 242,766 |
| Ink Swamp, s 0, ahead | 147 | 147 | 315,641 | 315,641 |
| Ink Swamp, s 0, left | 43 | 43 | 259,261 | 259,261 |
| Ink Swamp, s 0, right | 37 | 37 | 185,847 | 185,847 |
| Ink Swamp, s 0, back | 35 | 35 | 215,435 | 215,435 |
| Ink Swamp, s 108, left | 79 | 79 | 191,909 | 191,909 |
| Ink Swamp, s 108, right | 78 | 78 | 191,927 | 191,927 |
| Ink Swamp, s 150, ahead | 61 | 61 | 194,295 | 194,295 |
| Ink Swamp, s 176, ahead | 29 | 29 | 216,719 | 216,719 |
| Furnace Moon, s 0, ahead | 145 | 148 | 225,489 | 266,501 |
| Furnace Moon, s 0, left | 135 | 138 | 219,941 | 260,953 |
| Furnace Moon, s 0, right | 53 | 55 | 124,561 | 128,593 |
| Furnace Moon, s 50, left | 47 | 49 | 119,163 | 123,195 |
| Furnace Moon, s 62, ahead | 32 | 34 | 115,657 | 119,689 |
| Furnace Moon, s 88, ahead (fight) | 44 | 44 | 138,533 | 138,509 |
| Furnace Moon, s 103, left (fight) | 25 | 27 | 119,447 | 123,479 |
| Furnace Moon, s 103, back (fight) | 117 | 118 | 142,357 | 146,173 |

- **Wind Gardens**: the same draw calls within 2 either way (the scatter batches and their shadows), about 27k fewer triangles: the plants left out of the sand, the rock and the snow. The view back from the landing was over the 350k ceiling before any of this and still is, 27k lower.
- **Basalt Mines and Ink Swamp**: identical. The new land is in the sphere they already drew.
- **Furnace Moon**: 2 or 3 more draw calls and 4,032 more triangles where the volcano is in view (rock 3,840, lava 192, smoke 36; the small cone it replaces gave back one call). From the landing, ahead and left, 41,012 more: the Basalt Mines hang in that sky, and their mountains now reach into the edge of the view, so their sphere (36,980 triangles) is drawn there. Still under 350k.
- **Load**: the page's load event came at 3.22 s without the biomes and 3.85 s with them (two runs each, local server, SwiftShader): the biome work on the three green spheres costs about 0.6 s. Not measured on a phone; a cache is in the open boxes.
- `node tools/biome-check.js` compares the landings of all four stars in the same game state: no draw call more on stars 1 to 3, two more on star 4.
- **Streams and lakes** (`node tools/biome-frames.js water-before --query "?fx=-water"` and `water-after`, every view above): one draw call more in every view of stars 1 to 3 (three at s 36 right, where the scatter batches vary by up to 2 from run to run, as above), since the one water mesh spans its star and some of it is nearly always in view, and its triangles: Wind Gardens 4,228 (2,755 net: the plants and stones left out of the water give back 1,473), Basalt Mines 4,360, Ink Swamp 3,540. The Furnace Moon is unchanged. The busiest view is still the one back from the landing of Wind Gardens, 377,208 triangles (374,453 before the water; over the 350k ceiling since before this issue, at 401,362 then).
- **Load, the water**: the page's load event came at 4.40 s with `?fx=-water` and 4.70 s with the water (three runs each, alternating, local server, SwiftShader; the machine was slower than in the line above, so compare only within a line): the water costs about 0.3 s. Not measured on a phone; a cache is in the open boxes.
- `node tools/frames.js`: the route frames show no water (the landing, the top of the bridge and the brake lever all look along the route) and differ from the sheets in `docs/frames/` only in the phase of the animation (flags, sails, wind streaks), so the sheets were left as they were.

## Open boxes

- Cacti and stones in the deserts, pines on the mountain slopes.
- A waterfall where a stream of Wind Gardens meets the canyon, seen from the bridge.
- ~~The volcano erupts every few seconds: a flash and lava bombs~~ (done, 6.12.2026, both volcanoes).
- A rumble with each eruption (`js/sfx.js`), louder near the volcano.
- Eruptions stronger in the last round of the fight.
- Glowing spots where the bombs land, cooling on the slope.
- A lava river from the volcano into the channel of the second fight.
- Wading on star 1: wet footsteps and rings on the water where the hero walks in it.
- Reeds on the shores, lily pads on the swamp's lakes.
- The sound of running water near a stream.
- Foam where a stream enters a lake, white water on the waterfalls.
- From far off a star draws only its sphere, so its beds show in the bed's colour: paint them in the water's colour, and the lakes show from far away too.
- The lakes' shimmer fades with distance: from space its stripes look too regular.
- A slope limit on star 1: today the hero runs up any slope within his reach, even the steep foot of a mountain. He could slide back on slopes above about 50 degrees.
- A faster build: `bio.normal` asks for the height four more times per vertex, and every vertex of the sphere is stored once per triangle around it. A cache by position would cut the biome work on Wind Gardens from about half a second to a fraction (measured in Node, not on a phone).
- Moshe's decision: open the new land to the hero on stars 2 and 3? Today the edge of the belt stops him at 46 and 40, and the deserts and mountains begin beyond it.
