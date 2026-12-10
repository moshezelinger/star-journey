# Basalt Mines: star 2 (issues #12 to #17)

Basalt Mines replaces the old "Crystal Planet" as the second of four stars. Story: `game-design/four-planets.md`. It is built by `js/basalt-mines.js` and plugs into `index.html` through the same hooks as Wind Gardens (see "Level table" below). The gate at the end launches to the next existing planet.

## Route (arc length `s` from the landing, `l` positive to the hero's right)

| s | What | Teaches |
|---|---|---|
| 0 | Jungle landing with Luigi. Three thuds from inside the mountain, with dust and a small shake; after the first three, Luigi and the hero talk (below) | Someone is calling for help: follow the knocks to the mountain |
| 10 | Power glove shrine | Hold Punch to charge, release to smash |
| 18..28 | Training yard: three cracked basalt boulders, one with a gold vein (5 coins) | A quick punch bounces off, a power punch breaks |
| 27.6 | Luigi waits in front of the spur wall and talks with the hero (below), then runs on once it is open | Why break it |
| 30..35 | Rock spur; three 1.2-unit-deep cracked slabs fill the 8-unit-high gap; one Power Punch each | What to break |
| 37..52 | Beetle valley: one basalt beetle, armoured in front | Make it miss; hit the cracked back when it is stuck |
| 50..56, l -10..-19 | Side grotto behind a cracked wall with gold (8 coins) | Leaving the path pays |
| 57..100 | Mine track climbing 9 units. Monkeys on the beams at s 82 and 99 roll waves of three stones; four alcoves with lanterns | Move from cover to cover |
| 100..118 | Junction: the beam cart held by a basalt block, Luigi at the switch, two tunnels; the big ape answers from the straight tunnel (below) | Why he cannot leave, and what he needs |
| 112 | Switch: straight to DK, right to a dead end (red cross sign); a bright tongue on the rails shows the line it is set to | Walk up to Luigi to switch it; the first time he explains the arrow |
| 124..136 | DK's chamber under a cracked, sagging roof; DK (s 126.8, l -2, beside the track, facing it) holds the last beam | Do not break the beam |
| 137 | Rubble that DK clears after the rescue | |
| 138..162 | Exit tunnel down to daylight | |
| 165..169 | The young villain at the launch pad aims his brush, laughs and flies off; the gate opens | |
| (flight) | On the way to the next star he flies in beside the hero and his paint hits: the hero glows purple from then on | The opening of star 3 |

Checkpoints: `landing` 0, `training` 15, `valley` 37, `mine` 57.5, `junction` 101, `chamber` 121, `exit` 140 (only after the rescue). There is no void here: losing three hearts returns the hero to the last checkpoint with full health.

## Mechanics

- **Power punch** (`index.html`, `TUNE.power.charge`): after the glove, holding the punch key or button charges the fist (an orange glow, then sparks when ready, 0.5 s by default). Letting go throws a power punch with a longer lunge. A quick press is still the normal punch, at once, so the old feel does not change. `P.hasPower` resets on a new game.
- **Punch targets** get one of three answers: cracked rock (boulders, the spur wall, the grotto wall, the cart block) bounces a quick punch with a "clang" and breaks under a power punch (one slab per hit at the spur, with text showing what remains); the beetle's front armour pushes it back; DK's beam is never broken, the roof shakes, dust falls and a hint explains why.
- **Basalt beetle** (`TUNE.beetle`): sees the hero within 14, warns for 0.8 s, charges straight for 1.5 s. If it touches the hero it costs a heart. If it misses, or hits the valley side, it stays stuck for 2.6 s with its cracked back glowing; only a power punch then defeats it (3 coins).
- **Rolling stones** (`TUNE.rocks`): each monkey throws a wave of three stones across the whole track every 3 s while the hero is in its stretch. Only the alcoves are safe (a double jump also clears one stone). A power punch shatters a stone. A monkey runs off when the hero reaches its beam.
- **Cart and switch**: a power punch on the block lets the cart roll. Walking up to Luigi throws the switch (a yellow arrow shows the way). Each throw is a short scene (`throwSwitch`, `mine-switch`, times `SW_*` on `S.pullT`): Luigi steps to the lever and pulls it with both hands, the switch's tongue (`S.tongue`, two bright rails at s 112) swings to the new line with a clack, the arrow turns over about half a second, goes a little past the mark and settles, and Luigi says where the cart will go. The first time, a talk (`mine-switch-talk`) explains the arrow first. On the dead-end branch the cart crashes, then comes back with a new block after 2.6 s. On the straight track it reaches DK and the rescue starts once. A rolling cart knocks the hero aside.
- **The boulder and the cart's run** (issue #155): a boulder that fell from the crack (`LAYOUT.boulder`, `S.boulderMesh`, `boulderSolid`) lies on DK's legs beside the track and reaches over its left rail, so he cannot move and cannot let go of his beam. When the cart is freed on the straight line, a scene (`cartRunScene`, `mine-cart-run`) rides behind it down the tunnel while Luigi shouts after it, and at s 116 (`LAYOUT.cartCut`) cuts to the chamber: the hero is now at its mouth and DK turns to the cart and shouts. The cart hits the boulder at about s 124.9 (`crashBoulder`): a slowed moment (`mine-boulder`, `slow: [0.55, 0.3]`) in which the boulder hops twice and rolls to the wall (`LAYOUT.boulder.rest`, clear of the post and of his way out), and the camera turns a little after it. The cart creeps on to its stop beside him.
- **The release** (issue #155, `poseRelease` in `js/basalt-mines.js`, times `R_*` on the rescue clock `S.rescueT`, which starts at the crash): DK, still holding the roof, turns back from the cart, tugs his legs out of the gravel and stands up straight (`poseFree`, to `R_FREE` = 1.6 s; he says his legs are free). Then, as before, shifted by `R_FREE`: he keeps the roof up with one arm and takes the cart's beam on his side with the other, lifts it off the deck and swings it up to stand from floor to roof at `LAYOUT.post` (dust falls where it meets the roof), taps it tight twice, lowers his own beam and lets it topple onto the floor. The cart's three beams are as long as the chamber is high at the post (`beamLen`), so the post fits exactly; every beam is held by a hand, lies on the cart or the floor, or stands from floor to roof. The post becomes a column the hero cannot walk through (`postSolid`). Then they talk, DK walks to the rubble (2.4 s) and clears it with three blows (issue #100). The rescue shot looks from the exit side down the gap between DK and the cart, then cuts to the rubble (a pan would cross his walk).
- **Walls**: ground steeper than 1.25 cannot be walked up and is slid down, so the mine walls and the spur cannot be climbed, even slowly. A hidden belt edge at |l| = 46 keeps the hero near the route. The chamber roof is a ceiling.
- **Camera**: the same follow camera as star 1, with this level's terrain and solids as the floor and the roof, block, rubble and cart as ray colliders. At the junction it backs off so Luigi, the switch, the cart and both tunnels fit in one frame. The rescue and the villain have fixed shots.
- **Day and night**: the same cycle, aimed over the middle of this route (`dayAxis`). Cracks, gold and lamps glow brighter at night.

## The story in talks (issue #155)

Five scenes through `ctx.talk` (index.html's `talkScene`: bubbles, voices, Next; the world waits), each played once, with the gestures of the brother and the hero (`talk()` in `js/basalt-mines.js`) and the big ape's own arm poses (`apeTalkPose`):

| Where | When | What the player learns |
|---|---|---|
| The landing (`mine-landing`) | after the first three knocks (4 s), anywhere before the spur wall (Luigi catches up if the hero ran ahead) | Knocks in threes are someone calling for help, as Luigi signalled with his lantern on star 1; his guess: one of their friends, flung here by the young villain, inside the mountain. Luigi only runs ahead after it |
| The spur wall (`mine-wall`) | the hero comes within 6 of the wall while it stands | The knocks come from right behind it; the sides are too steep; the glove breaks it, one layer per charged punch (or: go back for the glove) |
| The junction (`mine-junction`) | s 101.5..112 while Luigi is at the switch | DK answers from the straight tunnel (a voice, no tail on the bubble): the roof cracked, a boulder fell from it onto his legs, his hands hold the roof up; he needs a hard blow on the boulder and a new beam. Luigi: the cart full of beams will knock the boulder off, but a block jams its wheels; the hero breaks the block, Luigi sets the switch |
| The lever (`mine-switch-talk`) | the first time the hero walks up to Luigi | The yellow arrow shows where the cart will go; now right, to the tunnel with the red cross, where the track ends in a wall; the knocks come from the straight one. Then he pulls the lever |
| After the release (`mine-freed`) | once his beam lies on the floor | DK thanks them, the beam holds and the boulder is off him; Luigi's guess was right; the young villain flung him here, painted the crack (the boulder fell from it) and blocked the exit with stones; he went to the launch pad. DK takes the stones apart |

After the three blows DK says "Daylight! Follow me!" and Luigi "Quick, before the little villain runs off!" over the play (`ctx.say`), which leads to the villain at the pad. With `?fx=-drama` each talk becomes one hint with its gist. Frames: `node tools/mines-talk-frames.js <label>` (every line), `node tools/cart-run-frames.js <label>` (the pull, the boulder, the run and the crash) and `node tools/rescue-frames.js <label>` (the release).

![Every line of the five talks](frames/mines-talk/after.jpg)

The pull at the lever (the tongue and the arrow), the boulder on his legs, the ride behind the cart, the cut to the chamber and the crash:

![The cart's run](frames/cart-run/after.jpg)

The release, before (left column: the rescue shot; right: a high side view) and after:

![The release before](frames/rescue/before.jpg)
![The release after](frames/rescue/after.jpg)

## Coins (decision)

Coins carry across the stars in `P.coins` (shown in the HUD). In the story they buy abilities in stars 3 and 4. Until then, every 10 coins gives a heart back (or a cheer when the hearts are full). Star 2 has 16: 5 in the gold vein, 8 in the grotto, 3 from the beetle. A new game resets them.

## The villain's ambush (decision by Moshe)

The young villain does not hit the hero at the pad; he hits him during the flight to the next star (`updateAmbush` in `index.html`). He appears beside the hero at a quarter of the flight, throws a paint blob at 42%, and leaves. `P.painted` stays on until a new game, and the hero glows purple (an emissive tint, no extra light). Star 3 (the Ink Swamp) starts from this state.

## Characters

Built in code in `js/characters.js` (`docs/characters.md`), as original designs: the brother with a lit lantern, the big ape in a hard hat holding the beam with both arms up, the basalt beetle (a dome of basalt columns, a front shield with a horn, glowing eyes, six legs; the glowing cracks on its back use the level's `crackMat`, and stars circle it while it is stuck), the mine monkeys in miner's helmets holding a stone overhead, and the young villain (a small imp in a beret and a paint-splashed apron, with the brush).

The big ape still shows the installed `dk` model by default ("Donkey Kong 64" by chicosantossaraiva, CC-BY 4.0); `?models=code` shows the code version. The other slots in `js/models.js` (`luigi`, `goomba`, `paratroopa`, `buzzy`, `ukiki`, `bowserjr`) are not installed, so the code characters show.

## Music (decision by Moshe, 28.11.2026)

"The Three-Knock Trail" (`assets/music/three-knock-trail.mp3`, 2:28, Moshe's Suno track: three knocks on log drums, a marimba groove, a muted brass and flute theme) plays while the hero is on star 2, and only then. It is `knock` in `js/music.js`, the shared player of all the songs, and `STAR_MUSIC` in `index.html` picks it for the `mines` theme. It loads during the flight to the star, comes in fast (so the three knocks are clear at the landing), rewinds when the hero leaves (each visit starts with the knocks), and the arpeggio waits while it plays. Volume 0.42, so the big ape's thuds underneath (the clue to follow) still come through. Open: the thuds and the song's own knocks overlap at the landing; to be judged by ear.

## Level table (`index.html`)

`LEVELS = { wind: WindGardens, mines: BasaltMines }` and `levelOf(planet)` replace the old `theme === "wind"` checks. A level module answers: `configure`, `shapeGround`, `wantsSmooth`, `smoothGround`, `build`, `attach`, `reset`, `update`, `query`, `drift`, `constrain`, `punchHit`, `aim`, `scripted`, `isLocked`, `respawn`, `cameraFloor`, `cameraFocus`, `cameraShot`, `cameraHint`, `colliders`, `exitDir`, `dayAxis`, `hudText`. The shared environment passed to `attach` gained `shake(v)` and `refreshHud()`.

## Performance (docs/performance-rules.md)

Measured in headless Chromium with software rendering (draw calls and triangles; no frame rate):

| Spot | Draw calls | Triangles (high) | Triangles (medium) |
|---|---|---|---|
| Star 1 landing (unchanged) | 319 | 310 thousand | 253 thousand |
| Star 2 landing | 195 | 269 thousand | 259 thousand |
| Star 2 climb | 86 | 188 thousand | 177 thousand |
| Star 2 junction | 76 | 189 thousand | 179 thousand |
| Star 2 chamber | 50 | 189 thousand | 178 thousand |

The release (issue #155, `node tools/rescue-frames.js`, same high side view of the chamber on `main` and on the branch): 63 draw calls and 207,860 triangles before, 66 to 67 and 207,874 after (the post he stands, and the brother in view). The release's own shot, which looks down the chamber to the junction: 158 to 159 calls and 253 thousand triangles, inside the budget (350 and 350 thousand). Nothing new is merged or instanced: the post is the cart beam he takes (one box, the kit's geometry), and his old beam is the same mesh as before.

The boulder and the switch (issue #155, second round): the boulder is one mesh with the rolling stones' geometry and material, the tongue three kit boxes. Same high side view: 67 to 69 calls and 208 to 209 thousand triangles (66 to 67 and 207,874 before). The release shot: 161 to 165 calls and 253 to 255 thousand triangles (158 to 159 and 253,070 before). The new shots (`node tools/cart-run-frames.js`): the pull 63 calls, the ride 71 to 74, the chamber and the crash 106 to 118, all under 210 thousand triangles.

The ground is one fine strip (0.6 units along the route, finer near it across) shaped by the same `terrainH` as the physics; trees, ferns, basalt columns and rail sleepers are instanced; every static part with a shared material is merged (`mergeStatic`). `?fx=-jungle` turns off the trees and ferns. Trees within reach of the walkable belt have a round trunk collider (in buckets along `s`); trees right next to a coin get none.

## Test hooks and scripts

`window.__dbg.goTo(1)` lands on star 2, `__dbg.powerPunch()` throws a charged punch, `__dbg.BasaltMines.debug` exposes the talks heard (`talked`; set `heard = true` to count them as heard after a reset), the release times (`times`) and the beams' ends (`beams`), the layout, terrain, breakables, beetle, stones, cart, switch, coins, rescue and villain state.

- `node tools/mines-check.js`: the three talks on the way (each once, with its lines; Luigi waits for the first and at the wall), glove, quick and power punch on cracked rock, gold coins, the three-layer spur wall (one slab per charged release, progress message and visual change, blocked until the third hit, restoration on reset), walls that cannot be climbed, beetle armour and the stuck back, beetle charge and sidestep, stones on the track and safety in an alcove, the monkey running off, the cart block, wrong switch and retry, Luigi's switch, the warning at DK's beam, the rescue (once), the release (the post from floor to roof, the old beam on the floor, one beam gone from the cart) and the talk after it, DK clearing the rubble, the exit tunnel, the villain at the pad, the gate, the paint hit during the flight, and the camera at 32 spot and angle combinations. `--shots` writes `tools/out/mines-wall.png`, `mines-rescue.png` and `mines-gate.png`.

## What was verified, and how

Headless Chromium with software rendering only. Frame rate and load time were not measured, touch was not tried on star 2, and no child has played it. DK is the only character model installed; the rest are built in code.

## Open questions for Moshe

- Download the six models that are not installed (Sketchfab needs a free sign-in), or allow a Sketchfab API key in the cloud environment `star-journey` so an agent can do it.
