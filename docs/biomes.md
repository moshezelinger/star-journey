# Deserts, mountains, plains and a volcano (issue #93)

Moshe asked (4.12.2026) for desert, mountain and plain land on the three green stars, laid out differently on each, only where nobody plays: the route and its puzzles stay as they are. Rivers may come later. On the boss star, a volcano.

The question this answers: when the player looks aside from the route, or comes in from space, does he see a varied world? Dunes, snowy peaks and open plains, in a different order on every green star, and on the Furnace Moon a tall volcano with lava in its mouth and smoke above it.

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
- The hero may walk 100 units off the route (the world edge), into the dunes and up the foothills. The planet sphere is about 4 units per triangle, too coarse for a dune or a ridge, so on that land he stands on the triangles as they are drawn, not on the exact height: `Biomes.meshGround` keeps the triangles with relief within reach, finds the one under (s, l) and answers where the line from the star's centre meets its plane, as a ray cast on the mesh would (a mix of the corner heights missed the plane by 0.16 units on a steep foothill). `terrainH` asks it only outside the play belt, so the belt is exactly as before.
- Trees, flowers, grass and stones are scattered with the same random stream as before. Plants that would fall on sand, rock or snow are left out after the draw, so everything near the route stands where it stood.
- Footsteps on sand sound and puff like dirt, on rock and snow like rock (`bio.surface`).
- The floating islands float above a mountain, never in it.

## The volcano

`buildVolcano()` in `js/furnace-moon.js`, on the left of the crater between the two fights (s 82, l -66). It replaces the left one of the three small cones (s 100, l -38). Its foot, 36 units in radius, sits on the crater wall, clear of the lava lake and the chasm, which both run round the moon; the summit stands 49 units over the base sphere, about 37 over the wall under it.

- **Rock**: one mesh, a polar grid (31 rings, 64 around), a concave cone with gullies, a rim lip with a breach where the lava pours out, and a crater 7 deep. Vertex colours from scorched black at the mouth to ash on the flanks, the inside lit orange by the lava. The `islandRock` grain.
- **Lava**: one mesh with the lava shader of the crater lake (the same clock): the lake in the mouth and three streams down the flanks.
- **Smoke**: one batch of 18 billboards that rise from the mouth, swell, lean away from the route and fade; the lowest ones glow from the lava below. Fog and night tint as the clouds of star 1. The shader moves the quads, so the batch carries its own bounds round the plume and is culled like any mesh when it is out of view.

Seen from the landing and the slope (ahead and to the left), and beside the hero in both fights. It never covers the black hole of the battle sky (checked ahead, aside and behind).

## Switches

- `?fx=-biomes`: no biome world, every green star as it was.
- `?fx=-volcano`: no volcano, the small left cone returns.

## Checks and frames

- `node tools/biome-check.js`: opens the game with `?fx=-biomes,-volcano` and without, and checks that `terrainH` inside every play belt is identical, that every decoration near the route of star 1 stands where it stood, the layout of each star, that the new land is in view from the landings, that the trench and canyon stay rings, that no plant stands on sand or rock, that on the dunes and up a foothill the physics stands the hero on the ground as drawn (a ray cast on the planet mesh, within 0.05 units) and his feet neither sink nor float beyond the game's own margin, that the volcano is in view and clear of the black hole, and the draw calls and triangles.
- `node tools/biome-frames.js <label>`: ground views from each route and each star from space, with draw calls and triangles; contact sheets in `docs/frames/biomes/`.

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

## Open boxes

- Rivers and lakes: at least one river on each green star, from the mountains down to the plain or a lake. One water mesh per star.
- Cacti and stones in the deserts, pines on the mountain slopes.
- A waterfall where the river of Wind Gardens meets the canyon.
- The volcano erupts every few seconds: a rumble, a flash and lava bombs, stronger in the last round of the fight.
- A lava river from the volcano into the channel of the second fight.
- Ripples where the hero wades a river on star 1.
- A slope limit on star 1: today the hero runs up any slope within his reach, even the steep foot of a mountain near the world edge. He could slide back on slopes above about 50 degrees.
- A faster build: `bio.normal` asks for the height four more times per vertex, and every vertex of the sphere is stored once per triangle around it. A cache by position would cut the biome work on Wind Gardens from about half a second to a fraction (measured in Node, not on a phone).
- Moshe's decision: open the new land to the hero on stars 2 and 3? Today the edge of the belt stops him at 46 and 40, and the deserts and mountains begin beyond it.
