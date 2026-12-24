# Scenery and free roaming (issues #173 and #175)

Moshe asked (24.12.2026) for better graphics over the whole game, balanced between its elements: templates that repeat themselves, more detail in the buildings and the trees; for the hero to walk anywhere on a star; and for the game to stay as fast as it was. The goal: wherever he goes, he sees a place somebody made, and nothing he cannot see stops him.

The order of the work was set by the budget. First the star is cut into areas, so that only what stands in front of the camera is drawn; what that saves pays for the detail.

## Areas (`js/cells.js`)

- A star is cut into triangles, the faces of an icosahedron cut again: about 38 units wide on star 1, 28 on the denser jungle of star 2. The ground is cut into larger ones (110).
- **One mesh for all that grows in an area**, whatever its kinds. `near`: the detailed trees, bushes and rocks. `small`: grass, flowers, ferns, only close by. `far`: the light versions. A mesh is written when the camera comes near (2 to 5 ms at worst, 0.1 ms in the middle case) and dropped when it is far again.
- `update(camera, near)` keeps only the areas above the horizon; three.js drops those outside the picture.
- A vertex takes 24 bytes: position, normal, colour with its glow, sway with its phase.
- Far from the route an area fills itself the first time it is seen (`F.wild`), with dice of its own, so the whole star is planted and costs nothing until somebody goes there.
- Checks go over the plants with `cells.things(fn)`.
- **A star far off in the sky is a light globe** (`F.sky`): from 2.8 radii away its ground is drawn with a quarter of the triangles. Stars 1 and 2 alone used to cost 111 thousand triangles in every view of star 3, for two small discs.
- **The ground is drawn last** of the solid things, and the sphere after the finer ground of the route. three.js sorts by material before distance, so the ground, the dearest surface on the screen, used to be lit also where a tree hides it. This alone took a fifth off a frame in the jungle.
- A weaker device (`QUALITY.grass` under 0.8) shows the detailed trees and the small plants from three quarters of the distance.

## Trees, plants and rocks (`js/flora.js`)

- Twelve kinds of trees (oak, poplar, birch, blossom, pine, kapok, palm, fig, mangrove, cypress, a dead snag, a charred one), five looks of rock with four shapes each, basalt columns and spikes, and seventeen small plants, from grass and tulips to cacti, cattails and water lilies. Each star has its own mix. Line-up: `node tools/flora-frames.js`.
- Everything that stood in the play belt still stands on the same spot (`tools/biome-check.js` compares them one by one).
- One material for all (`Flora.material`), lit per vertex: it costs a fraction of what the standard material did on so many leaves. The wind sways in the vertex shader.
- **Leaves open in front of the hero.** A crown between the camera and the hero, or right at the lens, turns to a sieve (`Flora.lookThrough`), so a wood never hides him. Only areas close to the camera carry that shader.

## Buildings (`js/buildings.js`)

The bodies keep their sizes, because the physics knows them. Each gets one more mesh with what a builder would add:

| Star | What | Detail |
|---|---|---|
| Home Star | the hero's house | shingles, timber frame, shutters, flower boxes, a porch, a stone foot, bricks on the chimney |
| 1 | windmill, bridge, floating islands | shingles, beams, a stone foot with steps, a door, windows, ivy, a weather vane; rope rails and trusses; twelve islands, no two alike, with ledges, hanging roots and woods |
| 2 | mine portal and frames, boulders, cracks, pad, shrine | braces, iron bands, lanterns, crates and barrels, a roof with a sign; cracks that branch; rounder broken boulders |
| 3 | hollow roots, huts, stepping stones, bridge, docks, trunks | living roots round the hollow; plank walls, doors, windows and stairs on the trunk huts; planks, posts and ropes |
| 4 | citadel, three bridges, pillar, shrine | courses of stone, battlements, a portcullis with teeth over it, barred windows with fire behind them, banners; slabs and chains |

- The three huts of star 3 and the three bridges of star 4 are the same on purpose: which one is real must not show in the wood or the stone.
- One building costs one draw call. All of a star's detail is 5 to 24 thousand triangles, and only what is in the picture is drawn.
- Frames: `node tools/building-frames.js now [star]`, and with `QUERY="?fx=-buildings"` the bodies alone.

## Ground, water, lava and sky

- **The relief of the grain** (`js/grain.js`) is worked out from the slope of the noise. It used to be measured between neighbouring pixels, which come in blocks of two by two, so close up the ground looked like coarse pixels. The eight corners of a cell of noise are hashed at once, which took about a sixth off the cost of the ground. The noise is turned out of line with walls and floors, so a flat wall no longer shows a grid of squares, and on built things it has a finer layer over it.
- **Noon light** keeps the colours of bright ground (`softLight`), and the greens of stars 1 and 2 and of the Home Star are a little less neon.
- **Paint and water on star 3** have waves, swirls and a rim of foam along the banks. **Lava** has plates of crust that drift, with a bright seam round each. All in the shader, no triangles (`liquid`).
- **The Furnace Moon's sky** by day is dusty red and not light blue (`air` in `js/furnace-moon.js`, `ashSky`). Only the sky and the haze change; the lights are the same, so the route reads as it did. The crimson battle sky is as it was.

## Free roaming (`js/roam.js`, issue #175)

- Every level had a wall nobody saw, 28 to 100 units off the route. It is gone: he walks to the poles and round the back.
- **He stands on what he sees.** Off the fine ground of the route his height is the height of the drawn triangle (`Cells.groundOf`), so he neither hangs over a dune nor sinks into it.
- **Pools and lava lakes go on far from the route** with fine banks of their own (`Roam.ditch`) and end in a shore, so no trap is walked round close by and no edge of the world shows. On star 1 the canyon stays a ring that only the bridge crosses.
- **Walls and slopes.** On the route his body stops 0.25 from whatever `query()` blocks (`js/walls.js`, issue #172). Farther out than the level's `edge`, steep ground a body's width ahead does not count as a wall, or every mountain would be one: there his own step decides, as before. Trunks and rocks stop his body everywhere.
- **The story stays on the route.** Scripts see him at the spot where he left it (`Roam.view`), so no scene, hint or checkpoint starts because he passes beside it behind a hill.
- **Trunks and rocks** far from the route are solid, and he slides round them (`roundTrunk` in `index.html`). In a lake the water carries him from the hips.
- `node tools/roam-check.js` walks out on both sides of every star, compares his feet with the drawn ground, drops him all over each star and checks that he can walk away, walks at trunks, and passes beside the scenes.

## What it costs

Eight fixed views a star at noon (`tools/scenery-frames.js`, frames `before-star1..4.jpg` and `after-star1..4.jpg` in `docs/frames/scenery/`). The budget is 350 draw calls and 350 thousand triangles.

| Star | Draw calls before | after | Triangles before (thousands) | after | Mean before | after |
|---|---|---|---|---|---|---|
| 1 | 29 to 215 | 57 to 221 | 274 to 382 | 77 to 229 | 300 | 148 |
| 2 | 24 to 204 | 52 to 193 | 198 to 295 | 90 to 210 | 226 | 163 |
| 3 | 26 to 138 | 90 to 218 | 193 to 320 | 140 to 250 | 243 | 203 |
| 4 | 24 to 146 | 70 to 212 | 122 to 273 | 74 to 174 | 169 | 128 |

The Home Star, in six views (`docs/frames/buildings/before-star0.jpg`, `now-star0.jpg`): 24 to 61 draw calls and 97 to 202 thousand triangles; the same views without the buildings, trees and liquids of this work: 25 to 62 and 75 to 180.

Time of a frame against the game before this work, in software rendering at 960 by 540. The two builds ran side by side and drew frames in turns, so read the difference and not the milliseconds:

| Star | Place | Before | After | Difference |
|---|---|---|---|---|
| 1 | landing | 214 | 225 | 5% slower |
| 1 | meadow | 202 | 200 | the same |
| 1 | windmill | 116 | 99 | 14% faster |
| 2 | landing | 126 | 127 | the same |
| 2 | jungle | 129 | 132 | 2% slower |
| 2 | valley | 111 | 114 | 3% slower |
| 3 | landing | 134 | 147 | 9% slower |
| 3 | roots | 143 | 142 | the same |
| 3 | grove | 106 | 119 | 12% slower |
| 4 | landing | 116 | 100 | 13% faster |
| 4 | shore | 81 | 80 | the same |
| 4 | arena | 78 | 74 | 5% faster |

The same duel after `main` came in (24.12.2026), against that `main`: star 1 landing 10% slower and meadow the same; star 3 landing 6% slower, roots the same, grove 15% slower. The logic of one step of the game: at most 0.04 ms more (0.18 against 0.14 on star 1).

A real computer and a real phone were not measured.

## Switches

`?fx=-flora`, `-buildings`, `-liquid`, `-ashSky`, `-softLight`, `-roam` (the old wall), each back to how it was.

